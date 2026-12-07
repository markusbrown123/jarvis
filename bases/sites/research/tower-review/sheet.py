import sys,glob
from PIL import Image
d,tag,cols,per=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
fs=sorted(glob.glob(f'{d}/{tag}-*.png'))
for k in range(0,len(fs),per):
    ch=fs[k:k+per]; ims=[Image.open(f) for f in ch]
    w=ims[0].width; h=ims[0].height
    sc=min(1.0, 1500/(cols*w)); tw,th=int(w*sc),int(h*sc)
    rows=(len(ims)+cols-1)//cols
    S=Image.new('RGB',(cols*tw,rows*th),'white')
    for i,im in enumerate(ims): S.paste(im.resize((tw,th)),((i%cols)*tw,(i//cols)*th))
    S.save(f'{d}/sheet-{tag}-{k//per}.png')
    print(f'{d}/sheet-{tag}-{k//per}.png',[c.split("/")[-1] for c in ch])
