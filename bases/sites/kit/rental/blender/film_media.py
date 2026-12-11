"""Meridian's garage film, from renders to the page's media (plain python3 with Pillow, and ffmpeg).

    python3 film_media.py --renders ~/jarvis/renders/rental/film --company demo [--cars amg-g63,...]

Reads, per car, what film.py rendered into <renders>/<car>/ (the overhead poster is shared: <renders>/poster-*.png
and its car boxes, the .json beside it):
    poster-desktop-1920.png/.json  poster-portrait-1080.png/.json   (taken from the first car's folder)
    land-desktop-1920.png  land-portrait-1080.png
    approach-desktop-1600/NNN.png  approach-portrait-720/NNN.png
    door-desktop-1280/NNN.png      door-portrait-720/NNN.png
and writes public/rental/film/<company>/:
    manifest.json                  posters, car boxes on them, and per car what exists
    poster-desktop.jpg  poster-desktop-1280.jpg  poster-portrait.jpg  poster-portrait-720.jpg
    <car>/approach-desktop.mp4  <car>/approach-portrait.mp4   (H.264, no sound, starts on the poster frame)
    <car>/land-desktop.jpg  <car>/land-portrait.jpg              (the clip's last frame, as a still)
    <car>/walk-desktop/NN.jpg  <car>/walk-portrait/NN.jpg        (the scroll: the walk to the driver's door, then
                                                                  a push through its window into the cabin image)
A cabin image is used only where the company names one (--cabin car=path:box), and is labelled illustrative.
"""
import argparse, json, os, shutil, subprocess, sys
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'rental', 'film'))
CABIN_FRAMES = 18          # the push into the cabin, after the walk's frames
WINDOW = {'desktop': (0.40, 0.42), 'portrait': (0.5, 0.3)}   # the driver's window on the walk's last frame (film.py DOOR_AT)


def jpg(im, path, q=82, width=None):
    im = im.convert('RGB')
    if width and im.width != width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, quality=q, optimize=True, progressive=True)
    return im.size


def frames(d):
    return sorted(f for f in os.listdir(d) if f.endswith('.png') and f[:-4].isdigit()) if os.path.isdir(d) else []


def clip(src_dir, out, fps, crf, size=None):
    fs = frames(src_dir)
    if not fs:
        return None
    os.makedirs(os.path.dirname(out), exist_ok=True)
    vf = ['format=yuv420p']
    if size:
        vf.insert(0, f'scale={size[0]}:{size[1]}:flags=lanczos')
    # every frame a keyframe would seek best but weighs too much: a short GOP keeps the first frame instant
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(fps), '-i', os.path.join(src_dir, '%03d.png'),
                    '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf), '-profile:v', 'high', '-g', '15',
                    '-vf', ','.join(vf), '-an', '-movflags', '+faststart', out], check=True)
    return {'frames': len(fs), 'fps': fps, 'bytes': os.path.getsize(out)}


def cover(im, w, h, cx=0.5, cy=0.5, zoom=1.0):
    """The image scaled to cover w x h (times zoom), centred on (cx, cy) of the source."""
    s = max(w / im.width, h / im.height) * zoom
    sw, sh = w / s, h / s
    x0 = min(max(cx * im.width - sw / 2, 0), im.width - sw)
    y0 = min(max(cy * im.height - sh / 2, 0), im.height - sh)
    return im.resize((w, h), Image.LANCZOS, box=(x0, y0, x0 + sw, y0 + sh))


def walk(src_dir, out_dir, width, cabin, window):
    """The walk's frames as JPEGs, then the push: the last frame zooms toward the side window while the cabin
    image comes up through it (eased), ending on the cabin."""
    fs = frames(src_dir)
    if not fs:
        return None
    if os.path.isdir(out_dir):
        shutil.rmtree(out_dir)
    os.makedirs(out_dir)
    last = None
    for i, f in enumerate(fs):
        im = Image.open(os.path.join(src_dir, f)).convert('RGB')
        if width != im.width:
            im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
        im.save(os.path.join(out_dir, f'{i:02d}.jpg'), quality=78, optimize=True, progressive=True)
        last = im
    n = len(fs)
    cab_from = None
    if cabin is not None and last is not None:
        w, h = last.size
        cab_from = n
        for k in range(CABIN_FRAMES):
            t = (k + 1) / CABIN_FRAMES
            e = t * t * (3 - 2 * t)
            ext = cover(last, w, h, window[0], window[1], 1 + 0.9 * e)
            cab = cover(cabin, w, h, 0.5, 0.5, 1.12 - 0.12 * e)
            a = min(1.0, max(0.0, (t - 0.15) / 0.6))
            a = a * a * (3 - 2 * a)
            Image.blend(ext, cab, a).save(os.path.join(out_dir, f'{n + k:02d}.jpg'), quality=80, optimize=True, progressive=True)
    return {'count': len(os.listdir(out_dir)), 'cabinFrom': cab_from, 'width': last.size[0] if last else None,
            'height': last.size[1] if last else None}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--renders', default=os.path.expanduser('~/jarvis/renders/rental/film'))
    ap.add_argument('--company', default='demo')
    ap.add_argument('--cars', default='amg-g63')
    ap.add_argument('--cabin', action='append', default=[], help='car=path:x0,y0,x1,y1 (0..1 of the image)')
    ap.add_argument('--fps', type=int, default=30)
    a = ap.parse_args()
    out = os.path.join(PUBLIC, a.company)
    os.makedirs(out, exist_ok=True)
    cars = [c for c in a.cars.split(',') if c]
    cabins = {}
    for spec in a.cabin:
        cid, rest = spec.split('=', 1)
        path, box = rest.rsplit(':', 1)
        x0, y0, x1, y1 = map(float, box.split(','))
        im = Image.open(os.path.expanduser(path)).convert('RGB')
        cabins[cid] = im.crop((round(x0 * im.width), round(y0 * im.height), round(x1 * im.width), round(y1 * im.height)))
        # the tile is small: a gentle sharpen after the upscale keeps it from going to mush (it stays labelled)
        cabins[cid] = cabins[cid].filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
    man = {'version': 1, 'note': 'Illustrative 3D model, not this exact car', 'poster': {}, 'cars': {}}
    first = os.path.join(a.renders, cars[0])
    for view, name, small in (('desktop', 'poster-desktop-1920', 1280), ('portrait', 'poster-portrait-1080', 720)):
        png = os.path.join(first, name + '.png')
        if not os.path.exists(png):
            sys.exit(f'missing {png}')
        im = Image.open(png)
        meta = json.load(open(os.path.join(first, name + '.json')))
        jpg(im, os.path.join(out, f'poster-{view}.jpg'), 84)
        jpg(im, os.path.join(out, f'poster-{view}-{small}.jpg'), 80, small)
        man['poster'][view] = {'src': f'poster-{view}.jpg', 'small': f'poster-{view}-{small}.jpg', 'smallWidth': small,
                               'width': im.width, 'height': im.height, 'boxes': meta['cars']}
    for cid in cars:
        r = os.path.join(a.renders, cid)
        entry = {}
        for view, approach, land, door, size in (('desktop', 'approach-desktop-1600', 'land-desktop-1920', 'door-desktop-1280', None),
                                                 ('portrait', 'approach-portrait-720', 'land-portrait-1080', 'door-portrait-720', None)):
            v = {}
            c = clip(os.path.join(r, approach), os.path.join(out, cid, f'approach-{view}.mp4'), a.fps, 23 if view == 'desktop' else 24, size)
            if c:
                v['approach'] = {'src': f'{cid}/approach-{view}.mp4', **c}
            lp = os.path.join(r, land + '.png')
            if os.path.exists(lp):
                w = 1920 if view == 'desktop' else 1080
                jpg(Image.open(lp), os.path.join(out, cid, f'land-{view}.jpg'), 84, w)
                v['land'] = f'{cid}/land-{view}.jpg'
            wk = walk(os.path.join(r, door), os.path.join(out, cid, f'walk-{view}'), 1280 if view == 'desktop' else 720,
                      cabins.get(cid), WINDOW[view])
            if wk:
                v['walk'] = {'dir': f'{cid}/walk-{view}/', **wk}
            if v:
                entry[view] = v
        if cid in cabins:
            entry['cabin'] = {'label': 'Illustrative cabin, not this exact car'}
        man['cars'][cid] = entry
    with open(os.path.join(out, 'manifest.json'), 'w') as fh:
        json.dump(man, fh, indent=1)
    print(json.dumps(man, indent=1)[:3000])


if __name__ == '__main__':
    main()
