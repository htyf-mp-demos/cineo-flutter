# Third-party assets

`src/ui/PlayerFeedback.tsx`, `src/ui/PlayerControls.tsx`,
`src/ui/EpisodePicker.tsx`, `src/ui/SourcePicker.tsx` and
`src/ui/MediaImage.tsx` and `src/ui/CatalogScreens.tsx` contain vector
outlines of Flutter Material Icons glyphs used by the player. They were
extracted from `MaterialIcons-Regular.otf` in
Flutter's official `fonts.zip` at
`flutter_infra_release/flutter/fonts/3012db47f3130e62f7cc0beabff968a33cbec8d8/fonts.zip`.
The archive's SHA-1 is `3012db47f3130e62f7cc0beabff968a33cbec8d8` and the
font's SHA-256 is `d9865b671a09d683d13a863089d8825e0f61a37696ce5d7d448bc8023aa62453`.
The applicable license is in [MaterialIcons_LICENSE.txt](MaterialIcons_LICENSE.txt).

The circular loading animation in `src/ui/CircularLoadingIndicator.tsx`, the
image progress arc in `src/ui/MediaImage.tsx`, and the loading line in
`src/ui/IndeterminateLine.tsx` follow the timing and geometry of Flutter
3.13.9’s progress indicators in
[`progress_indicator.dart`](https://github.com/flutter/flutter/blob/3.13.9/packages/flutter/lib/src/material/progress_indicator.dart).
Copyright 2014 The Flutter Authors. The applicable BSD license is in
[Flutter_LICENSE.txt](Flutter_LICENSE.txt).
