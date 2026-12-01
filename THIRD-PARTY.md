# Third-party notices

## libretro-database

Year and genre of hashed ROMs are filled at runtime from [libretro-database](https://github.com/libretro/libretro-database) `metadat/` files (`src/domain/libretroMeta.ts`), matched by CRC32. The data is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); it is downloaded on request and not shipped with the app. Genre names are translated to Portuguese.

## iBox

Console sheets (`src/domain/consoleCatalog.ts`, translated) and console photos (`public/platforms/`, see its `CREDITS.md` for each photo's own licence) come from [iBox](https://github.com/atzski/ibox), as do the ROM header reader (`src-tauri/src/rom_serial.rs`), the GameTDB scan URL rules (`src/domain/gametdb.ts`) and extra dump formats (`src/domain/scan/platformMap.ts`).

Full box scans are loaded at runtime from [GameTDB](https://www.gametdb.com), whose images are free to use; they are not shipped with the app.

```
MIT License

Copyright (c) 2026 iBox contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
