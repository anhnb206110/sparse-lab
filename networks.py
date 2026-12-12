"""Anchored scalar spring network and grounded resistor network.

Every free node has an unknown displacement/potential. Each edge contributes
w[[1,-1],[-1,1]]; fixed endpoint contributions move into b. The connected
backbone and positive weights make the reduced matrices SPD and irreducibly
diagonally dominant, suitable for all four stationary iterations.
"""
import math
import numpy as np
from scipy import sparse
from solver import System, row_data


def assemble_network(p):
    N=p.node_count
    springs=p.model=='springs'
    fixed={N:0.,N+1:0. if springs else 0.}
    if not springs:fixed[N]=p.voltage
    edges=[]
    def edge(a,b,w):edges.append(dict(a=a,b=b,weight=float(w)))
    weight=p.stiffness if springs else 1/p.resistance
    # Positive but nonuniform edge weights demonstrate nonconstant diagonals.
    for i in range(N-1):edge(i,i+1,weight*(1 if i%2==0 else .6))
    edge(N,0,weight);edge(N-1,N+1,weight)
    if p.cross_link:
        if springs and N>2:edge(0,N-1,.4*weight)
        if not springs:
            for i in range(0,N-3,2):edge(i,i+3,.5*weight)
            if N>3:edge(0,N-1,.7*weight)
    rows=[];cols=[];values=[];rhs=np.zeros(N)
    if springs:rhs[min(p.load_node,N)-1]=p.force
    for e in edges:
        a,b,w=e['a'],e['b'],e['weight']
        for u,v in ((a,b),(b,a)):
            if u>=N:continue
            rows.append(u);cols.append(u);values.append(w)
            if v<N:rows.append(u);cols.append(v);values.append(-w)
            else:rhs[u]+=w*fixed[v]
    A=sparse.coo_matrix((values,(rows,cols)),shape=(N,N)).tocsr();A.sort_indices()
    positions=[dict(x=95+(650*(i+1)/(N+1)),y=360) for i in range(N)] if springs else [
        dict(x=420+230*math.cos(-math.pi/2+2*math.pi*i/N),y=410+230*math.sin(-math.pi/2+2*math.pi*i/N)) for i in range(N)]
    positions += [dict(x=95,y=360),dict(x=745,y=360)] if springs else [dict(x=420,y=65),dict(x=180,y=85)]
    metadata=dict(graph=True,model=p.model,edges=edges,positions=positions,
                  fixed={str(k):v for k,v in fixed.items()},
                  unit='m' if springs else 'V',value_label='Chuyển vị' if springs else 'Điện thế',
                  equation_label='K u = F' if springs else 'G V = I',
                  edge_count=len(edges),load_node=min(p.load_node,N)-1)
    system=System(p,A,rhs,np.zeros(N),dict(fixed),0.,metadata)
    metadata['rows']=[row_data(system,i) for i in range(N)]
    return system
