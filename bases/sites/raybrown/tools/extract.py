"""Turn the crawled HTML into one catalogue: sections > artists > galleries/projects > items, plus news.
Usage: python3 extract.py OUT_DIR/html catalog.json"""
import re, json, os, sys, html
H=sys.argv[1]; OUT=sys.argv[2]
A="https://assets.lookbookspro.com/ray-brown-productions/"
def rd(n):
    p=os.path.join(H,n+'.html'); return open(p).read() if os.path.exists(p) else None
def T(s): return html.unescape(re.sub(r'<[^>]+>','',s or '')).strip()
def main(b):
    i=b.find('<div class="header_background">'); b=b[i:] if i>=0 else b
    return re.sub(r'<script[\s\S]*?</script>','',b)
def items(b):
    out=[]
    for m in re.finditer(r'<li id="item-[^>]*class="m_item([^"]*)"[^>]*asset="([0-9a-f-]+)"[^>]*data-aspect-ratio="([\d.]+)"[\s\S]*?</li>',b):
        cls,uid,ar=m.group(1),m.group(2),float(m.group(3)); blk=m.group(0)
        img=re.search(r'filename="([^"]+)"',blk) or re.search(r'poster="([^"]+)"',blk)
        raw=(re.search(r'<div class="m_txt">([\s\S]*?)</div>',blk) or [None,''])[1]
        txt=' · '.join(x for x in (T(p) for p in re.split(r'<[^>]+>',raw)) if x)
        alt=T((re.search(r'alt="([^"]*)"',blk) or [None,''])[1]).strip(' -')
        href=(re.search(r'<a href="([^"]+)"',blk) or [None,None])[1]
        it={"href":re.sub(r'/{2,}','/',href) if href else None,"id":uid,"ar":round(ar,4),"img":img.group(1) if img else A+f"lg_{uid}.jpg","cap":txt or alt}
        if 'assettype2' in cls:
            it["type"]="video"; it["clip"]=A+f"lgclip_{uid}.mp4"; it["video"]=A+f"fullhd_{uid}.mp4"
        else: it["type"]="image"
        out.append(it)
    return out
SECTIONS=[("film-photography","Film & Photography"),("ai-cgi","AI & CGI"),("dps","DPs"),("styling-beauty","Styling & Beauty")]
files=set(f[:-5] for f in os.listdir(H))
data={"sections":[],"news":[]}
for slug,name in SECTIONS:
    sb=main(rd(slug)); sec={"slug":slug,"name":name,"artists":[]}
    seen=[]
    for h,lab in re.findall(r'<a href="/'+slug+r'/((?:[a-z0-9-]+/)?[a-z0-9-]+)/?"[^>]*>([\s\S]*?)</a>',sb):
        h=h.strip('/')
        if slug=='styling-beauty' and h.count('/')!=1: continue
        if slug!='styling-beauty' and '/' in h: continue
        if h not in [s for s,_ in seen]: seen.append((h,T(lab)))
    for apath,aname in seen:
        fp=f"{slug}__"+apath.replace('/','__')
        ab=rd(fp)
        if not ab: continue
        ab=main(ab)
        nm=T((re.search(r'artist_subnav_name"><a[^>]*>([\s\S]*?)</a>',ab) or [None,aname])[1]) or aname
        art={"slug":apath.replace('/','-'),"path":apath,"division":apath.split('/')[0] if '/' in apath else None,"name":nm,"cover":(items(ab) or [None])[0],"galleries":[],"projects":[]}
        for gh,gl in re.findall(r'<a href="/'+slug+'/'+apath+r'/+([a-z0-9-]+)/?"[^>]*><span class="n_label">([\s\S]*?)</span>',ab):
            if gh=='featured-work' or any(g["slug"]==gh for g in art["galleries"]): continue
            gb=rd(f"{fp}__{gh}")
            if gb: art["galleries"].append({"slug":gh,"name":T(gl),"items":items(main(gb))})
        for f in sorted(files):
            pre=f"{fp}__featured-work__"
            if f.startswith(pre) and '__' not in f[len(pre):]:
                pb=main(rd(f)); its=items(pb)
                title=T((re.search(r'<title>([\s\S]*?)</title>',rd(f)) or [None,''])[1]).split(' - ')[-1]
                if its: art["projects"].append({"slug":f[len(pre):],"name":title,"items":its})
        if art["galleries"] or art["projects"]: sec["artists"].append(art)
    data["sections"].append(sec)
for f in sorted(files):
    if not f.startswith('news__') or f.count('__')!=1: continue
    b=main(rd(f)); m=re.search(r'<div id="static" class="blog detail">([\s\S]*)',b)
    if not m: continue
    b=m.group(1)
    g=lambda p:T((re.search(p,b) or [None,''])[1])
    media=[]
    for li in re.findall(r'<li class="lbpro_asset([^"]*)">([\s\S]*?)</li>',b):
        v=re.search(r'rel="([^"]+\.mp4)"',li[1]); im=re.search(r'<img src="([^"]+)"',li[1])
        media.append({"type":"video" if v else "image","img":im.group(1) if im else None,"video":v.group(1) if v else None})
    artist_href=(re.search(r'blog_artist"><a href="/([^"]+)"',b) or [None,None])[1]
    data["news"].append({"slug":f[6:],"title":g(r'blog_title">([\s\S]*?)</h4>'),"artist":g(r'blog_artist">([\s\S]*?)</h3>'),"artist_href":artist_href,"date":g(r'blog_date">([\s\S]*?)</h5>'),"body":g(r'<div class="blog_body">([\s\S]*?)</div>\s*<div class="blog_content">'),"media":media})
from datetime import datetime
def pd(s):
    try: return datetime.strptime(s,"%B %d, %Y")
    except: return datetime(1900,1,1)
data["news"].sort(key=lambda n:pd(n["date"]),reverse=True)
# home hero
hb=main(rd('home')); data["home"]=items(hb)
json.dump(data,open(OUT,'w'),indent=1)
imgs=set(); vids=set()
for s in data["sections"]:
    for a in s["artists"]:
        for g in a["galleries"]+a["projects"]:
            for it in g["items"]:
                imgs.add(it["img"]); 
                if it["type"]=="video": vids.add(it["video"])
    print(s["name"],len(s["artists"]),"artists",sum(len(a["galleries"]) for a in s["artists"]),"galleries",sum(len(a["projects"]) for a in s["artists"]),"projects")
for n in data["news"]:
    for m in n["media"]:
        if m["img"]: imgs.add(m["img"])
        if m["video"]: vids.add(m["video"])
print("news",len(data["news"]),"home items",len(data["home"]),"unique images",len(imgs),"videos",len(vids))
