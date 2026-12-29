from PIL import Image, ImageFilter, ImageEnhance
import numpy as np, random, os
o='out/'; g='../game/mdl/'; os.makedirs(g,exist_ok=True)
def bleed(im):
    a=np.asarray(im).copy(); rgb=im.convert('RGBA'); acc=np.zeros(a.shape[:2]+(3,),np.float32); wsum=np.zeros(a.shape[:2],np.float32)
    pm=(a[...,:3].astype(np.float32)*(a[...,3:]/255.)).clip(0,255).astype(np.uint8); A=Image.fromarray(a[...,3]); P=Image.fromarray(pm)
    for r in (2,8,40):
        bp=np.asarray(P.filter(ImageFilter.GaussianBlur(r))).astype(np.float32); ba=np.asarray(A.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)/255; m=(wsum==0)&(ba>.02); acc[m]=bp[m]/ba[m][:,None]; wsum[m]=1
    acc[wsum==0]=a[a[...,3]>200][:,:3].mean(0); k=a[...,3]<250; a[k,:3]=acc[k].clip(0,255); return Image.fromarray(a)
L=Image.new('RGBA',(1024,1024))
for i in range(4): L.paste(Image.open(o+f'leaf{i}.png'),((i%2)*512,(i//2)*512))
bleed(L).save(g+'leaf.webp',quality=86,exact=True,method=5,alpha_quality=80)
bleed(Image.open(o+'palm.png')).save(g+'palm.webp',quality=88,exact=True,method=5)
