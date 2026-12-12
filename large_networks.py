"""Same weighted physical networks as networks.py, implicit O(N) iterations.

No edge list, CSR, full RHS or residual vector is allocated. Only float64
iterates are full-sized. Returned profiles and rows are explicitly sampled.
"""
import math,time
import numpy as np
from numba import njit
from hardware import memory_info


def weight(p):return float(p.stiffness if p.model=='springs' else 1/p.resistance)


def row(p,i):
    N=p.node_count;w=weight(p);neighbors={};diag=0.
    def add(j,value):
        nonlocal diag
        diag+=value
        neighbors[j]=neighbors.get(j,0.)-value
    if i>0:add(i-1,w*(1 if (i-1)%2==0 else .6))
    if i<N-1:add(i+1,w*(1 if i%2==0 else .6))
    if i==0 or i==N-1:diag+=w
    if p.cross_link:
        if p.model=='springs' and N>2:
            if i==0:add(N-1,.4*w)
            if i==N-1:add(0,.4*w)
        elif p.model=='resistors':
            if i%2==0 and i<=N-4:add(i+3,.5*w)
            if i>=3 and (i-3)%2==0:add(i-3,.5*w)
            if N>3:
                if i==0:add(N-1,.7*w)
                if i==N-1:add(0,.7*w)
    neighbors[i]=diag;cols=sorted(neighbors)
    rhs=(p.force if i==min(p.load_node,N)-1 else 0.) if p.model=='springs' else (w*p.voltage if i==0 else 0.)
    return dict(index=i,i=i+1,j=1,columns=cols,values=[neighbors[c] for c in cols],rhs=rhs,pointer=None)


def samples(p):
    N=p.node_count
    special=[0,1,N-2,N-1]
    if p.model=='springs':
        load=min(p.load_node,N)-1;special += [max(0,load-1),load,min(N-1,load+1)]
    return np.unique(np.concatenate((np.linspace(0,N-1,min(72,N),dtype=np.int64),special))).astype(np.int64)


def describe(p):
    N=p.node_count;ids=samples(p);w=weight(p);springs=p.model=='springs';m=len(ids)
    edge_count=N+1+(1 if springs and p.cross_link and N>2 else 0)
    nnz=3*N-2
    if p.cross_link:
        if springs and N>2:nnz+=2
        elif not springs and N>3:
            chords=(N-2)//2
            edge_count+=chords+1;nnz+=2*(chords+1)-(2 if N==4 else 0)
    size=min(N,160);occupancy=np.zeros((size,size),dtype=int)
    # These networks have offsets ±1, ±3 and the endpoint cross-link.
    # Sampling both sides of every bin boundary covers every occupied bin,
    # including parity-dependent chords, without visiting N rows.
    for r in range(size):
        lo=(r*N+size-1)//size;hi=((r+1)*N+size-1)//size-1
        for i in {lo,lo+1,lo+2,lo+3,hi,hi-1,hi-2,hi-3}:
            if lo<=i<=hi:
                for j in row(p,i)['columns']:occupancy[i*size//N,j*size//N]=1
    rows=[row(p,int(i)) for i in ids]
    preview=np.zeros((9,9))
    for i in range(9):
        r=row(p,i)
        for j,v in zip(r['columns'],r['values']):
            if j<9:preview[i,j]=v
    nb=abs(p.force) if springs else abs(w*p.voltage)
    return dict(graph=True,network_sampled=True,matrix_free=True,model=p.model,n=m,N=m,full_N=N,
                sample_indices=ids.tolist(),h=0,nnz=nnz,density=nnz/(N*N),
                csr_bytes=12*nnz+4*(N+1),dense_bytes=N*N*8,working_bytes=16*N,
                boundary={str(N):0 if springs else p.voltage,str(N+1):0},
                b=[r['rhs'] for r in rows],source=[],norm_b=nb,omega_sor=None,
                matrix_preview=preview.tolist(),occupancy=occupancy.tolist(),occupancy_aggregated=N>size,
                rows=rows,row=rows[0],edges=[],positions=[],fixed={str(N):0 if springs else p.voltage,str(N+1):0},
                unit='m' if springs else 'V',value_label='Chuyển vị' if springs else 'Điện thế',
                equation_label='K u = F' if springs else 'G V = b',edge_count=edge_count,
                weight=w,load_node=min(p.load_node,N)-1)


@njit(cache=True,nogil=True,inline='always')
def terms(x,i,N,springs,cross,w,load,force,voltage):
    diag=0.;total=force if springs and i==load else 0.
    if not springs and i==0:total=w*voltage
    if i>0:
        a=w*(1 if (i-1)%2==0 else .6);diag+=a;total+=a*x[i-1]
    if i<N-1:
        a=w*(1 if i%2==0 else .6);diag+=a;total+=a*x[i+1]
    if i==0 or i==N-1:diag+=w
    if cross:
        if springs and N>2:
            if i==0:diag+=.4*w;total+=.4*w*x[N-1]
            if i==N-1:diag+=.4*w;total+=.4*w*x[0]
        elif not springs:
            if i%2==0 and i<=N-4:diag+=.5*w;total+=.5*w*x[i+3]
            if i>=3 and (i-3)%2==0:diag+=.5*w;total+=.5*w*x[i-3]
            if N>3:
                if i==0:diag+=.7*w;total+=.7*w*x[N-1]
                if i==N-1:diag+=.7*w;total+=.7*w*x[0]
    return diag,total


@njit(cache=True,nogil=True)
def sweep(x,y,springs,cross,w,load,force,voltage,omega,jacobi,reverse):
    N=len(x)
    for k in range(N):
        i=N-1-k if reverse else k
        diag,total=terms(x,i,N,springs,cross,w,load,force,voltage)
        value=(1-omega)*x[i]+omega*total/diag
        if jacobi:y[i]=value
        else:x[i]=value


@njit(cache=True,nogil=True)
def residual(x,springs,cross,w,load,force,voltage):
    total=0.
    for i in range(len(x)):
        diag,rhs=terms(x,i,len(x),springs,cross,w,load,force,voltage)
        r=rhs-diag*x[i];total+=r*r
    return math.sqrt(total)


def solve(p,req,method,cancel,progress,pace,seconds=60):
    N=p.node_count;springs=p.model=='springs';w=weight(p);load=min(p.load_node,N)-1
    args=(springs,p.cross_link,w,load,float(p.force),float(p.voltage))
    needed=8*N*(2 if method=='jacobi' else 1)+256*1024**2
    memory=memory_info()
    if memory and needed>.75*memory['available_bytes']:
        raise ValueError(f'Cần khoảng {needed/1024**3:.2f} GiB; RAM trống {memory["available_bytes"]/1024**3:.2f} GiB. Hãy giảm số nút hoặc giải phóng RAM.')
    tiny=np.zeros(4);warm=(springs,p.cross_link,w,min(load,3),float(p.force),float(p.voltage))
    sweep(tiny,tiny.copy(),*warm,1.,True,False);residual(tiny,*warm)
    x=np.full(N,req.initial,dtype=np.float64);y=np.empty_like(x) if method=='jacobi' else x
    ids=samples(p);sample=lambda:x[ids].copy()
    nb=abs(p.force) if springs else abs(w*p.voltage);threshold=max(req.atol,req.rtol*nb)
    nr=residual(x,*args);hist=[[0,nr,nr/nb if nb else None]];frames=[dict(k=0,x=sample().tolist())]
    start=time.perf_counter();compute=0.;waited=0.;stride=1;last=0.;k=0
    status='converged' if nr<=threshold else 'maxiter'
    progress(method,0,nr/nb if nb else nr,sample(),compute,hist)
    if status!='converged':
        for k in range(1,req.maxiter+1):
            if cancel.is_set():status='cancelled';k-=1;break
            if time.perf_counter()-start-waited>seconds:status='time_limit';k-=1;break
            t=time.perf_counter();omega=1. if method in ('jacobi','gs') else req.omega
            sweep(x,y,*args,omega,method=='jacobi',False)
            if method=='jacobi':x,y=y,x
            if method=='ssor':sweep(x,y,*args,omega,False,True)
            nr=residual(x,*args);compute+=(time.perf_counter()-t)*1000
            if not math.isfinite(nr):raise ArithmeticError('Giá trị lặp không hữu hạn.')
            hist.append([k,nr,nr/nb if nb else None])
            if k%stride==0:
                frames.append(dict(k=k,x=sample().tolist()))
                if len(frames)>200:stride*=2;frames=[f for f in frames if f['k']%stride==0]
            now=time.perf_counter();rate=pace()
            if rate>0 or now-last>=.1 or nr<=threshold or k==req.maxiter:
                progress(method,k,nr/nb if nb else nr,sample(),compute,hist);last=now
            if nr<=threshold:status='converged';break
            if rate>0:
                t=time.perf_counter();cancel.wait(max(0,1/rate-(t-now)));waited+=time.perf_counter()-t
    values=sample().tolist()
    if frames[-1]['k']!=k:frames.append(dict(k=k,x=values))
    return dict(method=method,omega=1 if method in ('jacobi','gs') else req.omega,status=status,
                iterations=k,sweeps=k*(2 if method=='ssor' else 1),history=hist,frames=frames,
                snapshot_stride=stride,trace=[],compute_ms=compute,setup_ms=0,wall_ms=(time.perf_counter()-start)*1000,
                pacing_ms=waited*1000,residual=nr,relative_residual=nr/nb if nb else None,threshold=threshold,
                x=values,reference_error=None,reference_error_relative=False,matrix_free=True)
