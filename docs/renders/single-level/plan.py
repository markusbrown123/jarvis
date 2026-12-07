import math
S=20; X0=-27; Y0=-27; W=60*S; H=88*S
def P(x,y): return (x-X0)*S,(y-Y0)*S
o=[]
a=o.append
a(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" font-family="Helvetica,Arial" >')
a(f'<rect width="{W}" height="{H}" fill="#0e1a24"/>')
# land (south of cliff edge y>-2 roughly) as a big shape; sea is the background
cx,cy=P(0,0)
a(f'<path d="M0 {P(0,8)[1]} Q {cx} {P(0,-30)[1]} {W} {P(0,8)[1]} L {W} {H} L 0 {H} Z" fill="#3b3a33"/>')
a(f'<text x="{cx}" y="{30}" fill="#7fa7c4" font-size="26" text-anchor="middle">OCEAN (north)</text>')
def arc(r0,r1,a0,a1,fill,st="none"):
    p=[]
    for i in range(41):
        t=math.radians(a0+(a1-a0)*i/40); p.append(P(r1*math.cos(t),-r1*math.sin(t)))
    for i in range(41):
        t=math.radians(a1-(a1-a0)*i/40); p.append(P(r0*math.cos(t),-r0*math.sin(t)))
    a('<path d="M'+' L'.join(f'{x:.1f} {y:.1f}' for x,y in p)+f' Z" fill="{fill}" stroke="{st}" stroke-width="2"/>')
arc(15,24,-8,188,"#c9bba2")              # terrace (travertine)
arc(19.6,23.2,100,152,"#3fa6c9","#e8f6ff") # infinity pool along the front-left edge; 4.6 m dry deck inside it
# guardrail along the whole exposed edge, open only at the stair landing (48-60 deg)
for g0,g1 in [(-8,48),(60,188)]:
    p=[P(24*math.cos(math.radians(t)),-24*math.sin(math.radians(t))) for t in [g0+(g1-g0)*i/60 for i in range(61)]]
    a('<path d="M'+' L'.join(f'{x:.1f} {y:.1f}' for x,y in p)+'" fill="none" stroke="#e8f6ff" stroke-width="4"/>')
# stair landing, open to the terrace
arc(21.5,24.6,48,60,"#bfae8e","#5a4a2a")
# stairs following the rock down to the dock on the sheltered east side
st=[(14.2,-20.0),(17.2,-19.2),(19.4,-17.0),(21.6,-15.6),(23.6,-13.6),(25.6,-12.0),(26.6,-10.2)]
a('<polyline points="'+' '.join(f'{P(x,y)[0]:.0f},{P(x,y)[1]:.0f}' for x,y in st)+'" fill="none" stroke="#5a5048" stroke-width="22" stroke-linejoin="round"/>')
a('<polyline points="'+' '.join(f'{P(x,y)[0]:.0f},{P(x,y)[1]:.0f}' for x,y in st)+'" fill="none" stroke="#d8ccb4" stroke-width="16" stroke-dasharray="3 5" stroke-linejoin="round"/>')
# dock, bench, low light

for bx,by in [(-19,-12),(-21,-6),(19,-11)]:
    x,y=P(bx,by); a(f'<ellipse cx="{x}" cy="{y}" rx="26" ry="18" fill="#8b8273"/>')
# gallery
a(f'<circle cx="{cx}" cy="{cy}" r="{15*S}" fill="#b98d5c" stroke="#1b1b1b" stroke-width="8"/>')
# glass on the sea half
p=[P(15.2*math.cos(math.radians(t)),-15.2*math.sin(math.radians(t))) for t in range(0,181,3)]
a('<path d="M'+' L'.join(f'{x:.1f} {y:.1f}' for x,y in p)+'" fill="none" stroke="#9fd8ff" stroke-width="6"/>')
# sliding door bay: centred at 90 deg, 13 bays
st=180/13
p=[P(15.2*math.cos(math.radians(t)),-15.2*math.sin(math.radians(t))) for t in [90-st/2+i*st/10 for i in range(11)]]
a('<path d="M'+' L'.join(f'{x:.1f} {y:.1f}' for x,y in p)+'" fill="none" stroke="#ffd54a" stroke-width="12"/>')
x,y=P(0,-16.8); a(f'<text x="{x}" y="{y}" fill="#3a2a00" font-size="18" text-anchor="middle" font-weight="bold">SLIDING DOOR</text>')
x,y=P(-13,-18.4); a(f'<text x="{x}" y="{y}" fill="#fff" font-size="17" text-anchor="middle" transform="rotate(-28 {x} {y})">INFINITY POOL</text>')
x,y=P(-8.4,-14.9); a(f'<text x="{x}" y="{y}" fill="#5a4a2a" font-size="11" text-anchor="middle" transform="rotate(-28 {x} {y})">dry deck 4.6 m</text>')
x,y=P(2.5,-21.6); a(f'<text x="{x}" y="{y}" fill="#2b1d0c" font-size="14" text-anchor="middle">OPEN TERRACE = OVERLOOK</text>')
x,y=P(2.5,-20.5); a(f'<text x="{x}" y="{y}" fill="#5a4a2a" font-size="11" text-anchor="middle">guardrail along the whole edge</text>')
for va in (20,75,96,168):
    X,Y=P(23.2*math.cos(math.radians(va)),-23.2*math.sin(math.radians(va))); a(f'<circle cx="{X}" cy="{Y}" r="6" fill="#00b080"/>')
x,y=P(-20.5,-19.5); a(f'<text x="{x}" y="{y}" fill="#00e0a0" font-size="11" text-anchor="middle">&#9679; view points</text>')
x,y=P(12.6,-16.6); a(f'<text x="{x}" y="{y}" fill="#2b1d0c" font-size="12" text-anchor="middle">STAIR LANDING &#8599;</text>')
x,y=P(12.6,-15.6); a(f'<text x="{x}" y="{y}" fill="#5a4a2a" font-size="10" text-anchor="middle">open to the terrace</text>')
x,y=P(21.0,-20.0); a(f'<text x="{x}" y="{y}" fill="#e8e0d0" font-size="12" text-anchor="start">STAIRS down the rock</text>')
x,y=P(21.0,-19.1); a(f'<text x="{x}" y="{y}" fill="#c8c0b0" font-size="10" text-anchor="start">(outdoors, to sea level)</text>')
x,y=P(29.6,-9.0); a(f'<text x="{x}" y="{y}" fill="#e8e0d0" font-size="12" text-anchor="start">DOCK</text>')
x,y=P(29.6,-8.0); a(f'<text x="{x}" y="{y}" fill="#c8c0b0" font-size="10" text-anchor="start">bench + low light</text>')
# ceiling ring + console
a(f'<circle cx="{cx}" cy="{cy}" r="{5*S}" fill="none" stroke="#fff2c8" stroke-width="4" stroke-dasharray="10 6"/>')
a(f'<circle cx="{cx}" cy="{cy}" r="{2.2*S}" fill="#2a2a2e"/>')
a(f'<circle cx="{cx}" cy="{cy}" r="{3.6*S}" fill="none" stroke="#e8d9b8" stroke-width="2"/>')
a(f'<text x="{cx}" y="{cy+6}" fill="#fff" font-size="16" text-anchor="middle">CONSOLE</text>')
x,y=P(0,-5.6); a(f'<text x="{x}" y="{y}" fill="#4a3418" font-size="14" text-anchor="middle">ceiling ring above (r 5 m), walk-around ring (r 3.6 m)</text>')
# perimeter items
def lab(x,y,t,c="#2b1d0c",s=15): X,Y=P(x,y); a(f'<text x="{X}" y="{Y}" fill="{c}" font-size="{s}" text-anchor="middle">{t}</text>')
def box(x0,y0,x1,y1,f,s="none",sw=2):
    X0_,Y0_=P(x0,y0); X1,Y1=P(x1,y1); a(f'<rect x="{X0_}" y="{Y0_}" width="{X1-X0_}" height="{Y1-Y0_}" fill="{f}" stroke="{s}" stroke-width="{sw}"/>')
box(-12.6,-3,-7.4,4,"#a58a6a"); box(-12,-2,-8,3,"#7a5a3a"); lab(-10,1,"LOUNGE")
X,Y=P(0,0); a(f'<circle cx="{X}" cy="{Y}" r="{4.4*S}" fill="none" stroke="#a58a6a" stroke-width="10" opacity="0.6"/>')
for sx,sy in [(-7.5,-7),(7.5,-7),(-6.5,10.5),(6.5,10.5)]:
    X,Y=P(sx,sy); a(f'<circle cx="{X}" cy="{Y}" r="14" fill="#e8e2d6" stroke="#333" stroke-width="2"/>')
lab(-7.5,-8.4,"STATUE",s=11); lab(7.5,-8.4,"STATUE",s=11); lab(-6.5,12.4,"STATUE",s=11); lab(6.5,12.4,"STATUE",s=11)
lab(-4.6,6.4,"RUGS (lounge, console ring)",s=11)
box(8.5,-3,11.5,3,"#5a3c22"); lab(10,0.5,"BAR",c="#fff")
lab(-9.6,9.2,"ARTWORK"); lab(9.6,9.2,"ARTWORK")
a(f'<path d="M{P(-13.6,7)[0]} {P(-13.6,7)[1]} Q {P(-11,12)[0]} {P(-11,12)[1]} {P(-6,13.8)[0]} {P(-6,13.8)[1]}" stroke="#e9e0cf" stroke-width="6" fill="none"/>')
a(f'<path d="M{P(13.6,7)[0]} {P(13.6,7)[1]} Q {P(11,12)[0]} {P(11,12)[1]} {P(6,13.8)[0]} {P(6,13.8)[1]}" stroke="#e9e0cf" stroke-width="6" fill="none"/>')
lab(0,-11,"GALLERY  (r 15 m, floor +0.00)",s=18)
# passage
box(-4,14.6,4,18,"#9a958c","#1b1b1b",3); lab(0,16.7,"PASSAGE 8 m, +0.00",c="#111",s=13)
# garage shell
box(-16.5,17.5,16.5,50.5,"#1f2124"); box(-16,18,16,50,"#6d6f70")
# rock behind bays (west/east strips)
box(-16,31,-13,44.5,"#3a352f"); box(13,31,16,44.5,"#3a352f")
# north zone
box(-16,18,-7,28,"#55585a"); X,Y=P(-11.5,23); a(f'<circle cx="{X}" cy="{Y}" r="{3.6*S}" fill="#2f3236" stroke="#9fd8ff" stroke-width="3"/>')
lab(-11.5,23.3,"TUMBLER",c="#fff",s=16); lab(-11.5,24.5,"flush turntable d 7.2 m",c="#cfe",s=12)
box(-7.4,18,-5.0,21,"#3a3d40","#aaa",1); box(-7.0,18.3,-5.4,20.3,"#b33a2a","#ffd54a",3); lab(-6.2,21.8,"ARMOUR",c="#fff",s=11)
box(-4.8,18,-2.4,44.5,"#8fd18f"); 
X,Y=P(-3.6,34); a(f'<text x="{X}" y="{Y}" fill="#0b3" font-size="14" text-anchor="middle" transform="rotate(-90 {X} {Y})">WALKING PATH 2.4 m</text>')
box(7,18,16,27,"#4b4a44","#d99a2b",3); lab(9.6,20.8,"WORK BAY",c="#fff",s=14)
box(9,22,14,25,"none","#ffd54a",3); lab(11.5,24,"service lift (empty)",c="#ffd54a",s=12)
box(15,18.4,15.8,26.6,"#a33"); 
box(15,18.4,15.8,20.2,"#222","#ccc",1)
lab(11.2,26.3,"tool cabinets + gun locker (east wall)",c="#fbb",s=10)
box(7.4,21.5,15,21.6,"#ffd54a")
box(7,27,16,30.5,"#3d3d3d"); lab(10.2,29.4,"R1",c="#fff",s=13); lab(14.6,29.4,"HONDA",c="#fff",s=13)
for xx in (9.0,13.0):
    box(xx-0.4,27.4,xx+0.4,30.2,"none","#ccc",1)
# arcade: against the work bay's north wall beside the gun locker, with a standing spot clear of the lift
box(12.4,19.6,14.9,21.4,"#4a3b5c","#c9a6ff",1)
box(13.0,18.2,14.6,19.4,"#111","#c9a6ff",2)
lab(10.6,19.2,"ARCADE \u2192",c="#e6d6ff",s=11); lab(13.6,21.1,"stand here",c="#e6d6ff",s=9)
# aisle
box(-2.4,18,7,50,"#7b7d7e"); lab(2.3,37,"DRIVE AISLE 9.4 m",c="#fff",s=16); lab(2.3,38.3,"+ 2.4 m walking path",c="#ddd",s=12)
# bays
west=["PORSCHE 911","KOENIGSEGG CC850","FERRARI 812"]; east=["BMW M5 CS","RANGE ROVER","HENNESSEY TRX"]
for i,(w,e) in enumerate(zip(west,east)):
    y0=31+i*4.5
    box(-11.8,y0,-4.8,y0+4.5,"#5e6062","#fff",2); lab(-8.3,y0+2.6,w,c="#fff",s=13)
    box(7,y0,13,y0+4.5,"#5e6062","#fff",2); lab(10,y0+2.6,e,c="#fff",s=13)
lab(-14,29.6,"bays 4.5 x 7 m",c="#ddd",s=10)
box(-16,44.5,16,50,"#828485"); lab(0,47.5,"APRON (TRX turns here)",c="#fff",s=14)
# garage door + driveway
box(-2.5,49.6,7.5,50.6,"#ffd54a"); lab(2.5,49,"GARAGE DOOR 10 m",c="#ffd54a",s=15)
box(-1.5,50.6,6.5,58,"#9a9a92"); lab(2.5,54.5,"DRIVEWAY",c="#222",s=15); lab(2.5,55.6,"from the coast road",c="#222",s=12)
lab(0,32.8,"",s=1)
lab(-19,38,"exposed rock",c="#bba",s=12)
# arrow path: console -> passage -> path
pts=[P(0,4),P(0,14),P(-1,17),P(-3.6,19.5),P(-3.6,43)]
a('<polyline points="'+' '.join(f'{x:.0f},{y:.0f}' for x,y in pts)+'" fill="none" stroke="#00e0a0" stroke-width="4" stroke-dasharray="12 8"/>')
rt=[(0,-15.4),(0,-17.4),(4,-18.6),(9,-19.4),(13.4,-19.6),(14.2,-20.0),(17.2,-19.2),(19.4,-17.0),(21.6,-15.6),(23.6,-13.6),(25.6,-12.0),(26.6,-8.8)]
a('<polyline points="'+' '.join(f'{P(x,y)[0]:.0f},{P(x,y)[1]:.0f}' for x,y in rt)+'" fill="none" stroke="#ff7a3d" stroke-width="4" stroke-dasharray="10 6"/>')
x,y=P(-25,58.6); a(f'<text x="{x}" y="{y}" fill="#ff7a3d" font-size="13">- - route: sliding door &#8594; terrace &#8594; landing &#8594; stairs &#8594; dock</text>')
x,y=P(-25,59.6); a(f'<text x="{x}" y="{y}" fill="#00e0a0" font-size="13">- - route: console &#8594; passage &#8594; walking path &#8594; bays</text>')
# dock, bench, low light
box(25.0,-10.2,29.2,-6.8,"#8a6a48","#3a2a18",2)
box(27.8,-9.8,28.9,-8.0,"#3a2a18")
X,Y=P(25.6,-7.4); a(f'<circle cx="{X}" cy="{Y}" r="7" fill="#ffd27a" stroke="#fff" stroke-width="2"/>')
# scale bar
x,y=P(-25,55); a(f'<rect x="{x}" y="{y}" width="{10*S}" height="8" fill="#fff"/><text x="{x}" y="{y-6}" fill="#fff" font-size="14">10 m</text>')
lab(16,57.5,"JARVIS Station, single-level plan (concept)",c="#fff",s=16)
a('</svg>')
open('plan.svg','w').write('\n'.join(o))
