# Roobert font assets

Roobert is a commercial font, not MIT or SIL OFL. The user confirmed Remotely holds the licences and authorized use of these fonts for internal Remotely videos. Keep the fonts and generated compositions within that licensed use; this notice does not grant external redistribution rights.

Full OTF files from Remotely's official website:

- `Roobert-Regular.otf`, weight 400: https://cdn.prod.website-files.com/630e1438bf383ecc96b14db0/630f04bd43db293e8e3ea2f8_Roobert-Regular.otf
- `Roobert-SemiBold.otf`, weight 600: https://cdn.prod.website-files.com/630e1438bf383ecc96b14db0/630f04bd4edc6b21dd2fecc5_Roobert-SemiBold.otf

Each file covers 424 Unicode code points, including English and Spanish copy. These are not the PDF's partial font subsets.

These two weights are the whole set Remotely publishes, and they are what the design system specifies:
Roobert Semi Bold 600 for headlines, buttons and emphasis, Inter Regular 400 for body text. SemiBold 600
display type is correct here, not a stand-in for something heavier.

Heavier weights appear in some older PDF-derived layouts. They are not part of the design system, and the
foundry files for them are not in this pack. CSS disables synthetic weights, so nothing is faked. Never
extract font subsets from the PDF. To use another licensed weight deliberately, supply the full OTF through
`--font-dir`.
