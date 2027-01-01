# The parts of a car that are not paint (glass, lamps, grilles, gaps), drawn flat and later wrapped onto the solid.
import skia,re
INK=0xE0101216
def col(c,a=1.):
    c=int(c[1:],16);return skia.Color(c>>16,c>>8&255,c&255,int(a*255))
class Sheet:
    def __init__(s,kind): # 'end' sheets use rear-picture units, 'side' sheets use side-picture units
        s.kind=kind;s.k=2 if kind=='end' else 2;w,h=(1100,920) if kind=='end' else (1500,540);s.s=skia.Surface(w*s.k,h*s.k);s.c=s.s.getCanvas();s.c.clear(0);s.c.scale(s.k,s.k);s.c.translate(*((550,290) if kind=='end' else (0,130)))
    def P(s,d):
        if isinstance(d,skia.Path):return d
        p=skia.Path();x=y=0;n={'M':2,'L':2,'H':1,'V':1,'C':6,'Q':4}
        for c,a in re.findall(r'([MLHVCQZ])([^MLHVCQZ]*)',d):
            v=[float(q) for q in re.findall(r'-?[\d.]+',a)]
            if c=='Z':p.close();continue
            for k in range(0,len(v),n[c]):
                q=v[k:k+n[c]];q=[q[0],y] if c=='H' else [x,q[0]] if c=='V' else q;{'M':p.moveTo if not k else p.lineTo,'L':p.lineTo,'H':p.lineTo,'V':p.lineTo,'C':p.cubicTo,'Q':p.quadTo}[c](*q);x,y=q[-2:]
        return p
    def paint(s,c,a=1.,w=0,blur=0,grad=None):
        p=skia.Paint(AntiAlias=True,Color=col(c,a))
        if w:p.setStyle(skia.Paint.kStroke_Style);p.setStrokeWidth(w);p.setStrokeCap(skia.Paint.kRound_Cap);p.setStrokeJoin(skia.Paint.kRound_Join)
        if blur:p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle,blur))
        if grad:y0,y1,cs=grad;p.setShader(skia.GradientShader.MakeLinear([(0,y0),(0,y1)],[col(x) for x in cs]))
        return p
    def fill(s,d,c='#101216',a=1.,blur=0,grad=None):s.c.drawPath(s.P(d),s.paint(c,a,0,blur,grad));return s
    def line(s,d,c='#07080a',w=3.,a=.9,blur=0):s.c.drawPath(s.P(d),s.paint(c,a,w,blur));return s
    def oval(s,x,y,a,b,c,al=1.,blur=0,w=0):s.c.drawOval(skia.Rect.MakeLTRB(x-a,y-b,x+a,y+b),s.paint(c,al,w,blur));return s
    def box(s,x,y,w,h,r,c,al=1.,blur=0,lw=0):s.c.drawRoundRect(skia.Rect.MakeXYWH(x,y,w,h),r,r,s.paint(c,al,lw,blur));return s
    def inside(s,d,f):s.c.save();s.c.clipPath(s.P(d),skia.ClipOp.kIntersect,True);f();s.c.restore();return s
    def both(s,f):f();s.c.save();s.c.scale(-1,1);f();s.c.restore();return s
    def text(s,t,x,y,size,c,w=None):
        f=skia.Font(skia.Typeface('DejaVu Sans',skia.FontStyle.Bold()),size);m=f.measureText(t);f.setScaleX(min(1,(w or 1e9)/m));m=f.measureText(t);s.c.drawString(t,x-m/2,y+size*.36,f,s.paint(c));return s
    def save(s,f):s.s.makeImageSnapshot().save(f,skia.kPNG);return f
def glass(s,d,seats=None): # dark glass, a touch lighter towards the top, with what can be seen through it
    def f():
        if seats:seats()
    s.fill(d,grad=(60,200,['#1b2126','#0b0d10']));s.inside(d,f);s.line(d,'#050607',5,1);return s
def lamp_red(s,d,y0,y1):
    s.fill(d,grad=(y0,y1,['#b3121a','#8a0a11']))
    def f():
        for y in range(int(y0),int(y1),5):s.line(f'M-500 {y}H500','#e0303a',1.2,.35)
    s.inside(d,f);return s.line(d,'#16070a',3.5,1)
def plate(s,y,t,bg,ink,hw=72,hh=34,edge=None):
    s.box(-hw-5,y-hh-5,2*hw+10,2*hh+10,8,'#08090a');s.box(-hw,y-hh,2*hw,2*hh,6,bg)
    if edge:s.box(-hw+5,y-hh+5,2*hw-10,2*hh-10,4,edge,1,0,2.5)
    return s.text(t,0,y,hh*1.35,ink,hw*1.7)
