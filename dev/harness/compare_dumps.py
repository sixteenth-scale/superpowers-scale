import json,base64,numpy as np,sys
b=lambda s,dt:np.frombuffer(base64.b64decode(s),dtype=dt)
A=json.load(open(sys.argv[1]));B=json.load(open(sys.argv[2]))
ra=[r[0] for r in A['regs']];rb=[r[0] for r in B['regs']]
tot=0;same=0;bad=[]
for p,q in zip(A['parts'],B['parts']):
    la=b(p['lab'],np.int32);lb=b(q['lab'],np.int32)
    na=np.array(ra+['-']);nb=np.array(rb+['-'])
    s=(na[la]==nb[lb]);tot+=len(s);same+=s.sum()
    if s.mean()<1: bad.append((p['name'][-18:],round(float(s.mean())*100,3)))
print('faces',tot,'same',round(same/tot*100,4),'%',bad[:14]);print([(r[1][:14],round(r[2])) for r in A['regs']]);print([(r[1][:14],round(r[2])) for r in B['regs']])
