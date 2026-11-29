# @skruv/liten (deprecated)

liten now ships with [skruv](https://github.com/skruv/skruv) itself (from skruv
0.8.0) as `skruv/liten`. This package only re-exports it, so existing imports
keep working.

To migrate, install skruv and change the import:

```js
import { e, r } from "skruv/liten"
```
