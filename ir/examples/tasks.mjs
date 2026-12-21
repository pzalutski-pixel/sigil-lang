// Short handwritten Python references on the stated sample domain.
// These omit overflow guards to give the baseline a size advantage.
export const tasks=[
 ['add','1:xy+','x,y','x+y',[3,5],8],
 ['affine','1:xy*z+','x,y,z','x*y+z',[3,5,-1],14],
 ['distance2','1:xz-d*yw-d*+','x,y,z,w','(x-z)**2+(y-w)**2',[1,2,4,6],25],
 ['clip','1:xyMzm','x,y,z','min(max(x,y),z)',[-4,-1,3],-1],
 ['abs','1:xA','x','abs(x)',[-6],6],
 ['trit','1:xt','x','(x>0)-(x<0)',[-5],-1],
 ['threshold','1:xy>','x,y','int(x>y)',[3,3],0],
 ['relu','1:x0M','x','max(x,0)',[-7],0],
 ['majority','1:xy+z+t','x,y,z','(x+y+z>0)-(x+y+z<0)',[-1,1,1],1],
 ['range','1:xy<!xz>!&','x,y,z','int(y<=x<=z)',[5,2,6],1],
 ['sum','1:0|sv+','a','sum(a)',[[1,2,3]],6],
 ['squares','1:0|svd*+','a','sum(v*v for v in a)',[[-2,1,3]],14],
 ['dot','1:0|svu*+','a,b','sum(x*y for x,y in zip(a,b))',[[1,-1,0,1],[4,3,7,-2]],-1],
 ['trit_dot','1:0|svtut*+','a,b','sum(((x>0)-(x<0))*((y>0)-(y<0)) for x,y in zip(a,b))',[[4,0,-4],[8,1,-1]],2],
 ['l1','1:0|svu-A+','a,b','sum(abs(x-y) for x,y in zip(a,b))',[[3,-2],[1,4]],8],
 ['sqerr','1:0|svu-d*+','a,b','sum((x-y)**2 for x,y in zip(a,b))',[[3,-2],[1,4]],40],
 ['mean','1:0|sv+|sn/','a','int(sum(a)/len(a)) if a else 0',[[-3,-4]],-3],
 ['peak','1:0|svAM','a','max(map(abs,a),default=0)',[[3,-8,2]],8],
 ['count','1:0|svx>+','x,a','sum(v>x for v in a)',[2,[2,3,5,1]],2],
 ['index_sum','1:0|siv*+','a','sum(i*v for i,v in enumerate(a))',[[3,4,5]],14],
 ['hamming','1:0|svu=!+','a,b','sum(x!=y for x,y in zip(a,b))',[[0,1,0],[0,0,1]],2],
 ['base27','1:0|s(27)*v+','a','sum(v*27**i for i,v in enumerate(a[::-1]))',[[2,3,4]],1543],
 ['energy','1:0|svd*+|sn/','a','int(sum(v*v for v in a)/len(a)) if a else 0',[[1,2,3]],4],
 ['vote','1:0|svt+|st','a','(lambda s:(s>0)-(s<0))(sum((v>0)-(v<0) for v in a))',[[-7,3,1]],1]
]
