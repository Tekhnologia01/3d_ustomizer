# GLB Model Optimization Guide

## Why optimize?

Raw Tripo-generated `.glb` files are often 30–80 MB with uncompressed 8K textures.
After optimization, the same file is typically **3–10 MB** — 5–15× faster to download.

## One-time CLI optimization

Run this on every uploaded GLB (replace paths accordingly):

```bash
npm run optimize:glb -- path/to/input.glb path/to/output.glb
```

The script runs:
```
npx @gltf-transform/cli optimize <input> <output> \
  --compress draco \
  --texture-compress webp \
  --texture-size 2048
```

### What it does
| Flag | Effect |
|---|---|
| `--compress draco` | Draco-compresses all mesh geometry (~60–80% smaller) |
| `--texture-compress webp` | Re-encodes textures as WebP (~30–60% smaller than PNG/JPEG) |
| `--texture-size 2048` | Downsizes any texture larger than 2048×2048 |

The setup viewer automatically decodes Draco via the `/draco/` decoder files
already served from `public/draco/`.

---

## Backend server: HTTP cache headers

For `.glb` files served from Django `media/`, add the following to your **nginx** config:

```nginx
location ~* \.glb$ {
    expires 1y;
    add_header Cache-Control "public, max-age=31536000, immutable";
}
```

Or in Django settings (using WhiteNoise):

```python
WHITENOISE_IMMUTABLE_FILE_TEST = lambda path, url: url.endswith('.glb')
```

> **Important:** Use versioned/hashed filenames so a new generation busts the browser
> cache automatically. The current backend saves files as
> `<productname>_3d.glb` — consider appending the DB record `id` or a hash.

---

## Where to hook this into the backend upload flow

The best place is **`customizer/views.py` → `complete_tripo_generation()`**, immediately
after the temporary `.glb` file is downloaded to `model_temp_path` and before
`model_owner.model_3d.save(...)` is called.

```python
# After writing model_response.content to model_temp_path:
import subprocess, shutil

optimized_path = model_temp_path.replace('.glb', '_opt.glb')
result = subprocess.run(
    ['npx', '@gltf-transform/cli', 'optimize', model_temp_path, optimized_path,
     '--compress', 'draco', '--texture-compress', 'webp', '--texture-size', '2048'],
    capture_output=True, timeout=120
)
if result.returncode == 0:
    os.unlink(model_temp_path)
    model_temp_path = optimized_path   # swap to optimized file
else:
    logger.warning('GLB optimization failed, using original: ' + result.stderr.decode())
```

This requires `node` / `npx` to be available on the server. If Node is not installed
on the Django server, run optimization as a post-processing step in a separate worker
(Celery task) or pre-optimize locally before uploading.
