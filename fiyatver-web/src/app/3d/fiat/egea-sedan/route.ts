const viewer = 'https://sketchfab.com/models/f591ec941c2f471c92a7dbe9a3c0c2bd/embed?autostart=1&amp;autospin=0';

export const dynamic = 'force-static';

export function GET() {
  // The separate document scopes the third-party frame permission to this viewer.
  return new Response(`<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Fiat Egea Sedan 3D</title>
  <style>
    html,body { height:100%; margin:0; background:#171a19; }
    iframe { display:block; width:100%; height:100%; border:0; }
  </style>
</head>
<body>
  <iframe src="${viewer}" title="Fiat Tipo Sedan 2021 · SQUIR3D"
    allow="autoplay; fullscreen" allowfullscreen></iframe>
</body>
</html>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

