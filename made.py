# The posters in "Everything we've made": one object each, in the colours of the thing itself. python made.py
import random
D='site/pictures/made/'
def out(n,body,defs=''): open(D+n+'.svg','w',encoding='utf8',newline='\n').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="1280" height="800"><defs>{defs}</defs>{body}</svg>')
CUR='M0 0V152L41 113L68 176L99 163L72 101L128 99Z'
def cur(x,y,s,fill,o=1,extra=''): return f'<path d="{CUR}" transform="translate({x} {y}) scale({s})" fill="{fill}" opacity="{o}" stroke-linejoin="round" {extra}/>'
FIRE='<linearGradient id="g" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="#4aa8ff"/><stop offset=".5" stop-color="#4b5cff"/><stop offset="1" stop-color="#9a3df5"/></linearGradient>'
def flames(colours,top):
    random.seed(11); s=''; k=20
    for i in range(32):
        h=int(2+2.2*(1+__import__('math').sin(i*.55))+random.random()*top)
        for j in range(h): s+=f'<rect x="{i*k+2}" y="{400-(j+1)*k+2}" width="16" height="16" fill="{colours[min(len(colours)-1,j*len(colours)//(h+1))]}" opacity="{round(1-.75*j/h,2)}"/>'
    return s
def bars(x,y,h,w,c='#10181a',seed=3):
    random.seed(seed); s='';e=x+w
    while x<e-3:
        b=random.choice([4,4,7,11]); b=min(b,e-x); s+=f'<rect x="{x}" y="{y}" width="{b}" height="{h}" fill="{c}"/>'; x+=b+random.choice([4,5,8])
    return s
def label(x,y,w,h,extra=''): # a shipping label
    p=w*.1; return f'<g {extra}><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="#fff"/><rect x="{x+p}" y="{y+p}" width="{w*.24}" height="{w*.24}" rx="3" fill="#10181a"/><rect x="{x+w*.46}" y="{y+p}" width="{w*.44}" height="{w*.075}" fill="#10181a"/><rect x="{x+w*.46}" y="{y+p+w*.15}" width="{w*.3}" height="{w*.075}" fill="#b9c3bf"/>'+bars(x+p,y+h-p-h*.36,h*.36,w*.8)+'</g>'
play=lambda x,y,r,bg,fg: f'<circle cx="{x}" cy="{y}" r="{r}" fill="{bg}"/><path d="M{x-r*.3} {y-r*.45}L{x+r*.5} {y}L{x-r*.3} {y+r*.45}Z" fill="{fg}" stroke="{fg}" stroke-width="{r*.12}" stroke-linejoin="round"/>'
# Firepad: one click, repeated
out('firepad','<rect width="640" height="400" fill="url(#g)"/>'+''.join(cur(112+i*70,96,1.18,'#fff',o) for i,o in enumerate([.14,.24,.4]))+cur(322,96,1.18,'#fff'),FIRE)
# Slipfeed: the label comes out by itself
out('slipfeed','<rect width="640" height="400" fill="#0b6b4a"/><g>'+label(205,106,230,330)+'</g><rect width="640" height="112" fill="#0b6b4a"/><rect x="150" y="92" width="340" height="30" rx="15" fill="#063f2b"/><path d="M205 107h230v16h-230z" fill="#fff"/><path d="M205 107h230v9h-230z" fill="#c9d8d0"/>')
# Golden Lockpick: every plate lined up
pl=''
for i in range(6):
    y=66+i*46; pl+=f'<rect x="130" y="{y}" width="380" height="32" rx="16" fill="#33291a"/>'
    for j in range(7): pl+=f'<circle cx="{158+j*54}" cy="{y+16}" r="{12 if j==3 else 5}" fill="{"#f2b632" if j==3 else "#6d5a37"}"/>'
out('lockpick','<rect width="640" height="400" fill="#17110a"/>'+pl)
# The tools: CloudsForge white and navy
out('split','<rect width="640" height="400" fill="#e4ecfb"/>'+label(112,74,178,252,'transform="rotate(-5 201 200)"')+'<g transform="rotate(5 439 200)"><rect x="350" y="74" width="178" height="252" rx="6" fill="#fff"/><rect x="370" y="96" width="86" height="15" fill="#10214a"/>'+''.join(f'<rect x="370" y="{140+i*36}" width="138" height="10" fill="#c3cfe6"/>' for i in range(4))+'<rect x="454" y="286" width="54" height="14" fill="#10214a"/></g><path d="M320 40V360" stroke="#2456d6" stroke-width="6" stroke-dasharray="16 14" stroke-linecap="round"/>')
out('label','<rect width="640" height="400" fill="#2456d6"/><rect x="110" y="236" width="70" height="105" rx="5" fill="#fff" opacity=".45"/><path d="M206 262L262 214M262 214h-34M262 214v34" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'+label(300,34,221,332))
out('click','<rect width="640" height="400" fill="#10214a"/>'+''.join(f'<circle cx="290" cy="164" r="{r}" fill="none" stroke="#7ea6ff" stroke-width="{w}" opacity="{o}"/>' for r,w,o in ((48,12,1),(96,9,.6),(150,7,.32),(210,5,.16)))+cur(290,164,1.1,'#fff'))
# The films
out('film-firepad','<rect width="640" height="400" fill="#0a0a1c"/>'+flames(['#4b5cff','#6a4dff','#9a3df5','#c56bff'],4)+play(320,168,74,'#fff','#4b38e8'))
out('film-slipfeed','<rect width="640" height="400" fill="#dcebdd"/>'+label(190,44,260,420).replace('#10181a','#0b6b4a')+play(320,206,74,'#0b6b4a','#fff'))
