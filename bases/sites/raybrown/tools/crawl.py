"""Crawl www.raybrownpro.com and save every page's HTML into OUT/html/.
Usage: python3 crawl.py OUT_DIR"""
import os, re, json, sys, time, html, urllib.request, concurrent.futures as cf
from urllib.parse import urljoin, urlparse
BASE="https://www.raybrownpro.com"
OUT=sys.argv[1]
SKIP=re.compile(r'^/(css|js|imgs|fonts|favicon|cdn-cgi)|\.(css|js|png|jpg|gif|svg|ico|xml|pdf|mp4)$',re.I)
def get(u):
    for i in range(3):
        try:
            r=urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0 site-migration"}),timeout=40)
            return r.geturl(), r.read().decode('utf-8','replace')
        except Exception as e:
            err=e; time.sleep(1+i)
    print("FAIL",u,err,file=sys.stderr); return u,None
def norm(h):
    p=urlparse(urljoin(BASE+"/",h))
    if p.netloc not in ("www.raybrownpro.com","raybrownpro.com",""): return None
    path=re.sub(r'/{2,}','/',p.path)
    if SKIP.search(path): return None
    # one page per image (…/<uuid>) repeats what the gallery page already lists
    if re.search(r'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/?$',path): return None
    if path.startswith(('/news/artist/','/news/category/','/lightbox')): return None
    if not path.endswith('/'): path+='/'
    return path
os.makedirs(OUT+'/html',exist_ok=True)
seen=set(['/']); queue=['/']; pages={}
with cf.ThreadPoolExecutor(5) as ex:
    while queue:
        batch,queue=queue,[]
        for path,(final,body) in zip(batch, ex.map(lambda p:get(BASE+p),batch)):
            if body is None: continue
            title=re.search(r'<title>(.*?)</title>',body,re.S)
            imgs=[]
            for m in re.finditer(r'<img\b[^>]*filename="(https://assets\.lookbookspro\.com/[^"]+)"[^>]*>',body):
                tag=m.group(0)
                g=lambda a:(re.search(a+r'="([^"]*)"',tag) or [None,None])[1]
                imgs.append({"src":m.group(1),"w":g('imgw'),"h":g('imgh'),"alt":html.unescape(g('alt') or '').strip(),"rel":g('rel')})
            clips=sorted(set(re.findall(r'https://assets\.lookbookspro\.com/[^"\'\s)]+\.(?:mp4|m3u8|webm)',body)))
            vids=sorted(set(re.findall(r'(?:vimeo\.com/(?:video/)?\d+|youtube\.com/embed/[\w-]+|youtu\.be/[\w-]+)',body)))
            pages[path]={"title":html.unescape(title.group(1).strip()) if title else "","images":imgs,"clips":clips,"embeds":vids,"html_len":len(body)}
            open(f"{OUT}/html/{path.strip('/').replace('/','__') or 'home'}.html","w").write(body)
            for h in re.findall(r'href="([^"#?]+)',body):
                n=norm(h)
                if n and n not in seen: seen.add(n); queue.append(n)
        print(len(pages),"pages, queue",len(queue),file=sys.stderr)
json.dump(pages,open(f"{OUT}/pages.json","w"),indent=1)
print("pages",len(pages),"images",sum(len(p["images"]) for p in pages.values()),"unique",len({i["src"] for p in pages.values() for i in p["images"]}),"clips",len({c for p in pages.values() for c in p["clips"]}),"embeds",len({c for p in pages.values() for c in p["embeds"]}))
