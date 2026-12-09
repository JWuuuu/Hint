# Share printer pictures

`source-2026-12-09.jpg` is the lavender printer Jack supplied (514 x 335, white page). It is the only copy in the
repository: keep it here so the printer can be rebuilt.

`build.py` cuts the white page away, places the printer on the canvas the share screen measures in
(1434 x 1097 units, paper slot at x 229 to 1201 and y 773 to 822, button at 1235, 631) and writes two pictures at
phone size (1032 px wide) into `public/receipt-printer/`:

- `hint-printer-lavender.png`: the bright theme's printer, as supplied.
- `hint-printer-lavender-night.png`: the same printer in the app's night plum, gold and lilac button kept.

    python3 build.py source-2026-12-09.jpg ../../public/receipt-printer

Needs `numpy`, `opencv-python` and `pillow`. A larger original (the first copy was 1554 x 1012 with a clear
background) would give crisper gold lines: replace the source and run the script again; the numbers at the top of
the script are in source pixels and need rescaling to match.
