"""Memory-bounded, lexicographic five-point iterations without assembling A.

Float64 throughout. Only Jacobi needs a second full grid. All displayed grids
are explicitly indexed samples; residuals are computed over ALL unknowns.
"""
import math
import time
import numpy as np
from numba import njit
from hardware import memory_info


def parameters(p):
    b = np.array([getattr(p, k) for k in ('top','bottom','left','right')], dtype=float)
    mode = {'none':0,'constant':1,'gaussian':2}[p.source]
    if p.preset == 'ones':
        b[:] = 1
        mode = 0
    return b, mode, p.strength/(p.n+1)**2


def rhs_moments(p):
    b, mode, q = parameters(p)
    if mode == 0:
        q = 0
    axis = np.exp(-((np.arange(1,p.n+1)/(p.n+1)-.5)**2)/(2*.12**2)) if mode==2 else np.ones(p.n)
    q2 = q*q*float(np.sum(axis*axis))**2
    edge = q*axis[0]*float(np.sum(axis))
    return q2, edge


def norm_rhs(p, initial=0):
    b, _, _ = parameters(p)
    b = b-initial
    q2, edge = rhs_moments(p)
    t,d,l,r = b
    return math.sqrt(max(0.,q2+p.n*float(b@b)+2*(t*l+t*r+d*l+d*r)+2*edge*float(np.sum(b))))


def rhs_at(p, i, j):
    b, mode, q = parameters(p)
    if mode == 0:
        q = 0.
    elif mode == 2:
        q *= math.exp(-(((i+1)/(p.n+1)-.5)**2+((j+1)/(p.n+1)-.5)**2)/(2*.12**2))
    return q+(b[0] if i==0 else 0)+(b[1] if i==p.n-1 else 0)+(b[2] if j==0 else 0)+(b[3] if j==p.n-1 else 0)


def row(p, index):
    i,j = divmod(index,p.n)
    cols = [index]
    if i: cols.append(index-p.n)
    if i<p.n-1: cols.append(index+p.n)
    if j: cols.append(index-1)
    if j<p.n-1: cols.append(index+1)
    cols.sort()
    # Exact pointer count without visiting all preceding rows.
    n=p.n
    preceding_full_rows = i*(5*n-2) - (n if i else 0)
    within = j*(5-(i==0)-(i==n-1))-(1 if j else 0)
    ptr = preceding_full_rows+within
    return dict(index=index,i=i+1,j=j+1,rhs=rhs_at(p,i,j),columns=cols,
                values=[4 if c==index else -1 for c in cols],pointer=[ptr,ptr+len(cols)])


def describe(p):
    n=p.n; N=n*n; size=min(n,80)
    ids=np.linspace(0,n-1,size,dtype=int)
    b,_,_=parameters(p)
    nnz=5*N-4*n
    occupancy=np.eye(160,dtype=int)
    for k in range(159):occupancy[k,k+1]=occupancy[k+1,k]=1
    q2,edge=rhs_moments(p)
    preview=np.diag(np.full(9,4))+np.diag(np.full(8,-1),1)+np.diag(np.full(8,-1),-1)
    return dict(n=size,N=size*size,full_n=n,full_N=N,sample_indices=ids.tolist(),h=1/(n+1),nnz=nnz,
                density=nnz/(N*N),csr_bytes=12*nnz+4*(N+1),dense_bytes=N*N*8,
                matrix_free=True,working_bytes=2*(n+2)**2*8,
                boundary=dict(zip(('top','bottom','left','right'),b.tolist())),
                b=[rhs_at(p,int(i),int(j)) for i in ids for j in ids],
                source=[],source_norm2=q2,source_edge_sum=edge,norm_b=norm_rhs(p),
                omega_sor=2/(1+math.sin(math.pi/(n+1))),matrix_preview=preview.tolist(),
                occupancy=occupancy.tolist(),occupancy_aggregated=True,row=row(p,0))


@njit(cache=True, nogil=True, inline='always')
def source_at(i,j,n,mode,q):
    if mode==0:return 0.
    if mode==1:return q
    return q*math.exp(-((i/(n+1)-.5)**2+(j/(n+1)-.5)**2)/(2*.12**2))


@njit(cache=True,nogil=True)
def jacobi(x,y,n,mode,q):
    for i in range(1,n+1):
        for j in range(1,n+1):
            y[i,j]=.25*(x[i-1,j]+x[i+1,j]+x[i,j-1]+x[i,j+1]+source_at(i,j,n,mode,q))


@njit(cache=True,nogil=True)
def sweep(x,n,w,mode,q,reverse):
    for ii in range(n):
        i=n-ii if reverse else ii+1
        for jj in range(n):
            j=n-jj if reverse else jj+1
            raw=.25*(x[i-1,j]+x[i+1,j]+x[i,j-1]+x[i,j+1]+source_at(i,j,n,mode,q))
            x[i,j]=(1-w)*x[i,j]+w*raw


@njit(cache=True,nogil=True)
def residual(x,n,mode,q):
    norm2=0.
    for i in range(1,n+1):
        for j in range(1,n+1):
            r=x[i-1,j]+x[i+1,j]+x[i,j-1]+x[i,j+1]+source_at(i,j,n,mode,q)-4*x[i,j]
            norm2+=r*r
    return math.sqrt(norm2)


def solve(p,req,method,cancel,progress,pace,seconds=20):
    n=p.n; b,mode,q=parameters(p)
    needed=(n+2)**2*8*(2 if method=='jacobi' else 1)+256*1024**2
    hardware=memory_info()
    if hardware and needed>.75*hardware['available_bytes']:
        raise ValueError(f'Lần chạy cần khoảng {needed/1024**3:.2f} GiB; RAM trống hiện tại {hardware["available_bytes"]/1024**3:.2f} GiB. Hãy giảm n hoặc giải phóng RAM.')
    # Compile on a tiny grid so startup is not charged as an iteration.
    tiny=np.zeros((4,4));jacobi(tiny,tiny.copy(),2,mode,q);sweep(tiny,2,1.,mode,q,False);residual(tiny,2,mode,q)
    x=np.full((n+2,n+2),req.initial,dtype=np.float64)
    x[0,:]=b[0];x[-1,:]=b[1];x[:,0]=b[2];x[:,-1]=b[3]
    y=x.copy() if method=='jacobi' else None
    ids=np.linspace(1,n,min(n,80),dtype=int)
    sample=lambda: x[np.ix_(ids,ids)].ravel().copy()
    nb=norm_rhs(p); nr=residual(x,n,mode,q);threshold=max(req.atol,req.rtol*nb)
    hist=[[0,nr,nr/nb if nb else None]]; frames=[dict(k=0,x=sample().tolist())]
    compute=0.;waited=0.;start=time.perf_counter();last=0.;stride=1;k=0
    status='converged' if nr<=threshold else 'maxiter'
    progress(method,0,nr/nb if nb else nr,sample(),compute,hist)
    if status!='converged':
        for k in range(1,req.maxiter+1):
            if cancel.is_set():status='cancelled';k-=1;break
            if time.perf_counter()-start-waited>seconds:status='time_limit';k-=1;break
            t=time.perf_counter()
            if method=='jacobi':jacobi(x,y,n,mode,q);x,y=y,x
            else:
                sweep(x,n,1. if method=='gs' else req.omega,mode,q,False)
                if method=='ssor':sweep(x,n,req.omega,mode,q,True)
            nr=residual(x,n,mode,q);compute+=(time.perf_counter()-t)*1000
            hist.append([k,nr,nr/nb if nb else None])
            if k%stride==0:
                frames.append(dict(k=k,x=sample().tolist()))
                if len(frames)>48:stride*=2;frames=[f for f in frames if f['k']%stride==0]
            now=time.perf_counter();rate=pace()
            if rate>0 or now-last>.1 or nr<=threshold or k==req.maxiter:
                progress(method,k,nr/nb if nb else nr,sample(),compute,hist);last=now
            if nr<=threshold:status='converged';break
            if rate>0:
                t=time.perf_counter();cancel.wait(max(0,1/rate-(t-now)));waited+=time.perf_counter()-t
    values=sample().tolist()
    if frames[-1]['k']!=k:frames.append(dict(k=k,x=values))
    return dict(method=method,omega=1 if method in ('gs','jacobi') else req.omega,status=status,
                iterations=k,sweeps=k*(2 if method=='ssor' else 1),history=hist,frames=frames,
                snapshot_stride=stride,trace=[],compute_ms=compute,setup_ms=0,wall_ms=(time.perf_counter()-start)*1000,
                pacing_ms=waited*1000,residual=nr,relative_residual=nr/nb if nb else None,
                threshold=threshold,x=values,reference_error=None,reference_error_relative=False,matrix_free=True)
