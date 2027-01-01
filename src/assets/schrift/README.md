# Noto Sans für das PDF

Nur für Namen, die die Standardschrift des PDF nicht kennt. Quelle: `@expo-google-fonts/noto-sans` 0.4.2,
SIL Open Font License 1.1 (`LICENSE-NotoSans.txt`). Verkleinert auf Latein, Griechisch und Kyrillisch:

```bash
pyftsubset NotoSans_400Regular.ttf --no-hinting --layout-features= --output-file=... \
  --unicodes="U+0020-007E,U+00A0-024F,U+0259,U+02B0-02FF,U+0300-036F,U+0370-03FF,U+0400-052F,U+1E00-1EFF,U+2010-2015,U+2018-201E,U+2020-2022,U+2026,U+2030,U+2039-203A,U+20AC,U+2116,U+2122,U+2212"
```

Nach jeder Änderung ein PDF mit Sonderzeichen **als Bild ansehen**. Der ausgelesene Text stimmt auch
dann, wenn auf dem Papier Buchstaben fehlen.
