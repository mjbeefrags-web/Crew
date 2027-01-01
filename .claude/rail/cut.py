import sys, importlib.util, numpy as np, cv2
from PIL import Image
R='D:/Projects/LocalBrand/'; S='C:/Users/BEAST/AppData/Local/Temp/claude/s/583001013794/scratchpad/rail/'
sp=importlib.util.spec_from_file_location('c',R+'scripts/cut-hoodies.py'); old=importlib.util.module_from_spec(sp); sp.loader.exec_module(old)
P=60
_px="1160,1330 1161,1405 1156,1488 1120,1497 1068,1498 1046,1462 1026,1425 1004,1370 985,1312 966,1400 952,1462 940,1470 420,1469 308,1466 298,1400 284,1315 276,1340 262,1400 252,1416 102,1416"
_b=" ".join(f"{float(p.split(',')[0])/12:.2f},{float(p.split(',')[1])/15:.2f}" for p in _px.split())
_o=old.OUTLINE.split(); _i=_o.index("97,84"); _j=_o.index("8.1,90"); old.OUTLINE=" ".join(_o[:_i+1])+" "+_b+" "+" ".join(_o[_j:])
def refine(photo,a):
    """Let the picture's own edge decide a 40 px band round the outline."""
    g=np.where(cv2.erode((a>.5).astype(np.uint8),np.ones((41,41),np.uint8))>0,cv2.GC_FGD,cv2.GC_PR_BGD).astype(np.uint8)
    g[(a>.5)&(g!=cv2.GC_FGD)]=cv2.GC_PR_FGD
    g[cv2.dilate((a>.5).astype(np.uint8),np.ones((71,71),np.uint8))==0]=cv2.GC_BGD
    lab=cv2.cvtColor(photo,cv2.COLOR_RGB2LAB).astype(int)
    g[(lab[...,0]>150)&(g!=cv2.GC_FGD)]=cv2.GC_BGD
    cv2.grabCut(photo[...,::-1].copy(),g,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK)
    m=((g==1)|(g==3)).astype(np.uint8)
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,cv2.getStructuringElement(2,(25,25))); m=cv2.morphologyEx(m,cv2.MORPH_OPEN,cv2.getStructuringElement(2,(9,9)))
    n,l,st,_=cv2.connectedComponentsWithStats(m); m=(l==1+np.argmax(st[1:,4])).astype(np.uint8)
    m=((cv2.GaussianBlur(m*255,(0,0),4)>140)*255).astype(np.uint8)
    return cv2.GaussianBlur(m,(0,0),1.2).astype(np.float32)/255
# quads: outer-top, inner-top, inner-bottom, outer-bottom. source on the right, target on the left
FIX={'mind-02':('deep-red',1396,dict(hem=([(895,1355),(770,1355),(770,1442),(875,1440)],[(248,1355),(372,1355),(372,1440),(262,1438)]),
        cuff=([(1097,1400),(965,1415),(1005,1495),(1098,1470)],[(56,1384),(185,1388),(148,1476),(58,1456)]))),
 'mind-03':('chocolate-brown',1408,dict(hem=([(945,1400),(640,1408),(640,1490),(922,1490)],[(215,1398),(637,1406),(637,1490),(238,1488)]),
        cuff=([(1132,1395),(985,1400),(1010,1497),(1128,1485)],[(15,1390),(162,1398),(140,1490),(22,1478)]))),
 'mind-04':('white',1416,dict(cuff=([(1160,1405),(1025,1425),(1065,1498),(1155,1490)],[(100,1400),(250,1414),(212,1490),(108,1482)]))),
 'mind-05':('petrol-blue',1418,dict(hem=([(880,1375),(740,1378),(740,1475),(862,1460)],[(222,1378),(365,1378),(365,1478),(238,1462)]),
        cuff=([(1112,1390),(960,1410),(985,1497),(1112,1490)],[(5,1385),(158,1392),(136,1482),(8,1474)]))),
 'mind-01':('black',None,{})}
def cut(key):
    colour,line,fix=FIX[key]
    photo=np.array(Image.open(f'{R}public/images/drops/studio/{key}-{colour}.webp').convert('RGB'))
    old.HEM={}  # keep everything down to the photo's own bottom
    a=old.garment(photo,colour).astype(np.float32)/255
    if colour=='black':
        lab=cv2.cvtColor(cv2.bilateralFilter(photo,9,30,9),cv2.COLOR_RGB2LAB).astype(int)-128
        yy,xx=np.mgrid[0:a.shape[0],0:a.shape[1]]
        wood=((yy<250)&(abs(xx-590)<190)&(lab[...,2]>13)&(lab[...,1]>2)).astype(np.uint8)*255
        wood=cv2.morphologyEx(cv2.morphologyEx(wood,cv2.MORPH_CLOSE,np.ones((15,15),np.uint8)),cv2.MORPH_OPEN,cv2.getStructuringElement(2,(15,15)))
        a=np.maximum(refine(photo,a),cv2.GaussianBlur(cv2.erode(wood,np.ones((5,5),np.uint8)),(0,0),1.2).astype(np.float32)/255)
    pad=lambda x,m:cv2.copyMakeBorder(x,P,P,P,P,m)
    rgb=pad(photo,cv2.BORDER_REPLICATE).astype(np.float32); a=pad(a,cv2.BORDER_CONSTANT)
    h,w=a.shape
    if line: a[line-4+P:, :int(w*.5)]*=(np.arange(int(w*.5))[None]>= (max(q[0] for q in fix['hem'][1]) if 'hem' in fix else 284)+P-1)
    for part in ('hem','cuff'):
        if part not in fix: continue
        src,dst=[np.float32(q)+P for q in fix[part]]
        M=cv2.getPerspectiveTransform(src,dst)
        warp=lambda x:cv2.warpPerspective(x,M,(w,h),flags=cv2.INTER_CUBIC)
        c,m=warp(rgb),np.clip(warp(old_a if part=='cuff' and False else a),0,1)
        q=np.zeros((h,w),np.float32); grow=dst.copy(); grow[2:,1]+=30; mid=dst[:,0].mean()
        grow[[0,3],0]-=16; grow[[1,2],0]+=(-4 if part=='cuff' else 40)
        cv2.fillConvexPoly(q,np.int32(grow),1); 
        # match the light of the cloth it joins
        join=(q>0)&(a>.95)&(m>.95)
        if join.sum()>200: c=c*np.clip(np.median(rgb[join],0)/np.maximum(np.median(c[join],0),1),.6,1.6)
        ramp=np.clip((np.mgrid[0:h,0:w][0]-(line+P-16))/10,0,1) if part=='hem' else np.clip((np.mgrid[0:h,0:w][0]-(dst[:2,1].min()+2))/12,0,1)
        k=(q*ramp)[...,None]
        if part=='hem': k=k*np.clip((dst[1,0]+34-np.mgrid[0:h,0:w][1])/26,0,1)[...,None]
        if part=='hem': k=k*(m[...,None]>.9)+k*(m[...,None]<=.9)*(np.mgrid[0:h,0:w][1]<dst[1,0]-20)[...,None]
        rgb=rgb*(1-k)+c*k; a=a*(1-k[...,0])+m*k[...,0]
    if key=='mind-03':
        y0,y1,x0,n=1402+P,1500+P,612+P,46
        for t in (rgb,a): t[y0:y1,x0:x0+n]=t[y0:y1,x0+n+6:x0+2*n+6][:, ::-1]
    # soft true edge from the photo, then cloth colour carried out to it
    a=np.clip(cv2.GaussianBlur(a,(0,0),1.2),0,1)
    solid=(cv2.erode((a>.98).astype(np.uint8),np.ones((5,5),np.uint8)))
    idx=cv2.distanceTransformWithLabels(1-solid,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)[1]
    lut=np.zeros((idx.max()+1,3),np.float32); lut[idx[solid>0]]=rgb[solid>0]
    near=lut[idx]; near=cv2.GaussianBlur(near,(0,0),1.5)
    rgb=np.where(solid[...,None]>0,rgb,near)
    out=np.dstack([np.clip(rgb,0,255),a*255]).astype(np.uint8)
    Image.fromarray(out).save(S+key+'.png'); return out
ims=[Image.fromarray(cut(k)) for k in ('mind-01','mind-02','mind-03','mind-04','mind-05')]
s=Image.new('RGBA',(5*560,700),(120,130,135,255))
for i,im in enumerate(ims): s.alpha_composite(im.resize((560,690)),(i*560,0))
s.convert('RGB').save(S+'cut.png')

z=Image.new('RGB',(2000,1500))
for i,im in enumerate(ims):
    b=Image.new('RGBA',im.size,(120,130,135,255)); b.alpha_composite(im); z.paste(b.convert('RGB').crop((0,1330,1320,1620)).resize((1000,220)) if 0 else b.convert('RGB').crop((0,1300,1320,1620)).resize((1000,242)),(i%2*1000,i//2*250))
b=Image.new('RGBA',ims[0].size,(120,130,135,255)); b.alpha_composite(ims[0]); z.paste(b.convert('RGB').crop((100,60,1100,700)).resize((1000,640)),(0,760))
b=Image.new('RGBA',ims[4].size,(120,130,135,255)); b.alpha_composite(ims[4]); z.paste(b.convert('RGB').crop((100,60,1100,700)).resize((1000,640)),(1000,760))
z.save(S+'zoom.png')

# thickness of each garment, in metres (1200 px = 0.80 m), for the light to model
M=.80/1200; H=[]
for im in ims:
    a=(np.array(im)[...,3]>128).astype(np.uint8); d=cv2.distanceTransform(a,cv2.DIST_L2,5)*M
    r=.052; d=np.minimum(d,r); t=np.sqrt(np.maximum(r*r-(r-d)**2,0))
    y,x=np.mgrid[0:a.shape[0],0:a.shape[1]]
    t+=.030*np.exp(-(((x-650)/190)**2+((y-300)/150)**2))*(d/r)
    L=cv2.cvtColor(np.array(im.convert('RGB')),cv2.COLOR_RGB2GRAY).astype(np.float32)/255
    f=cv2.GaussianBlur(L,(0,0),13)-cv2.GaussianBlur(L,(0,0),45)
    keep=cv2.GaussianBlur(1-((abs(x-640)<330)&(y>420)&(y<1380)).astype(np.float32),(0,0),25)
    t+=np.clip(f,-.12,.12)*.05*keep*(d/r)
    H.append(cv2.resize(cv2.GaussianBlur(t.astype(np.float32),(0,0),6),(660,810),interpolation=cv2.INTER_AREA))
np.stack(H).astype(np.float16).tofile(S+'height.bin')
