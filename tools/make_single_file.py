"""Pack the built app into one HTML file that opens without a server: python3 tools/make_single_file.py OUT.html
Run `npm run build` first."""
import base64, pathlib, re, sys
dist = pathlib.Path(__file__).resolve().parent.parent / 'dist'
html = (dist / 'index.html').read_text()
b64 = lambda p: base64.b64encode(p.read_bytes()).decode()
css = next((dist / 'assets').glob('*.css')).read_text()
css = re.sub(r'url\(["\']?\.?/?([\w./-]+\.woff2)["\']?\)', lambda m: f"url(data:font/woff2;base64,{b64(dist / 'assets' / pathlib.Path(m[1]).name)})", css)
css = re.sub(r',url\([^)]*\.woff\) format\(["\']?woff["\']?\)', '', css)
js = next((dist / 'assets').glob('index-*.js')).read_text().replace('</script', '<\\/script')
html = re.sub(r'\s*<(script|link)\b[^>]*(registerSW|manifest|stylesheet|favicon|apple-touch|type="module")[^>]*>(</script>)?', '', html)
html = html.replace('</head>', f'<link rel="icon" href="data:image/svg+xml;base64,{b64(dist / "favicon.svg")}"><style>{css}</style></head>')
html = html.replace('</body>', f'<script type="module">{js}</script></body>')
pathlib.Path(sys.argv[1]).write_text(html)
print(sys.argv[1], len(html) // 1024, 'KB; outside links left:', re.findall(r'(?:src|href)="(?!data:)[^"]+"', html[:4000]))
