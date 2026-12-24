from PIL import Image
import numpy as np
def bake_lighting(im,s,S):
    if not s.get('interior'):return im
    colors={'forge':(255,160,79),'hearth':(255,157,72),'brazier':(255,153,66),'campfire':(255,153,66),'cooking-pot':(255,175,89),'alchemy':(255,207,129),'enchanter':(112,172,255),'telvanni-staff-table':(141,168,122),'winterhold-focus':(83,169,255),'winterhold-garden':(85,163,216),'shrine':(255,207,129),'ritual-altar':(255,207,129)}
    a=np.asarray(im,dtype=np.float32).copy();h,w=a.shape[:2];a*=.91
    for p in s.get('props',[]):
        if p['type'] not in colors:continue
        x,y=((p['x']+(p.get('w',1)/2 if not s.get('dungeon') else .5))*S,(p['y']+(p.get('h',1)/2 if not s.get('dungeon') else .5))*S);r=(max(3,2+max(p.get('w',1),p.get('h',1))*.6) if not s.get('dungeon') else 3)*S;x0,x1=max(0,int(x-r)),min(w,int(x+r));y0,y1=max(0,int(y-r)),min(h,int(y+r))
        yy,xx=np.mgrid[y0:y1,x0:x1];wt=(np.clip(1-np.hypot(xx-x,yy-y)/r,0,1)**2*.36)[:,:,None]
        a[y0:y1,x0:x1]=a[y0:y1,x0:x1]*(1-wt)+np.array(colors[p['type']],np.float32)*wt
    if not s.get('dungeon'):
        # Warm, legible indoor ambient light with softer dark corners.
        yy,xx=np.ogrid[:h,:w];cx,cy=w*.5,h*.48
        edge=np.clip(np.hypot((xx-cx)/max(1,w*.74),(yy-cy)/max(1,h*.74)),0,1)
        a*=1-.09*edge[:,:,None]
    return Image.fromarray(np.uint8(np.clip(a,0,255)))
