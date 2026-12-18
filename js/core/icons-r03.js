// Shared outline icons. CSS masks preserve translated text and accessible names.
(()=>{
/* Lucide SVGs
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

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
*/
  const shapes={
  "FolderKanban": "<path d=\"M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z\"/><path d=\"M8 10v4\"/><path d=\"M12 10v2\"/><path d=\"M16 10v6\"/>",
  "ChartGantt": "<path d=\"M10 6h8\"/><path d=\"M12 16h6\"/><path d=\"M3 3v16a2 2 0 0 0 2 2h16\"/><path d=\"M8 11h7\"/>",
  "ChartColumn": "<path d=\"M3 3v16a2 2 0 0 0 2 2h16\"/><path d=\"M18 17V9\"/><path d=\"M13 17V5\"/><path d=\"M8 17v-3\"/>",
  "Settings": "<path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
  "ShieldCheck": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/><path d=\"m9 12 2 2 4-4\"/>",
  "UserPlus": "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><line x1=\"19\" x2=\"19\" y1=\"8\" y2=\"14\"/><line x1=\"22\" x2=\"16\" y1=\"11\" y2=\"11\"/>",
  "FolderPlus": "<path d=\"M12 10v6\"/><path d=\"M9 13h6\"/><path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\"/>",
  "Clock3": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6h4\"/>",
  "CalendarDays": "<path d=\"M8 2v4\"/><path d=\"M16 2v4\"/><rect width=\"18\" height=\"18\" x=\"3\" y=\"4\" rx=\"2\"/><path d=\"M3 10h18\"/><path d=\"M8 14h.01\"/><path d=\"M12 14h.01\"/><path d=\"M16 14h.01\"/><path d=\"M8 18h.01\"/><path d=\"M12 18h.01\"/><path d=\"M16 18h.01\"/>",
  "CalendarRange": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"4\" rx=\"2\"/><path d=\"M16 2v4\"/><path d=\"M3 10h18\"/><path d=\"M8 2v4\"/><path d=\"M17 14h-6\"/><path d=\"M13 18H7\"/><path d=\"M7 14h.01\"/><path d=\"M17 18h.01\"/>",
  "Calendar": "<path d=\"M8 2v4\"/><path d=\"M16 2v4\"/><rect width=\"18\" height=\"18\" x=\"3\" y=\"4\" rx=\"2\"/><path d=\"M3 10h18\"/>",
  "CalendarCheck": "<path d=\"M8 2v4\"/><path d=\"M16 2v4\"/><rect width=\"18\" height=\"18\" x=\"3\" y=\"4\" rx=\"2\"/><path d=\"M3 10h18\"/><path d=\"m9 16 2 2 4-4\"/>",
  "CalendarFold": "<path d=\"M3 20a2 2 0 0 0 2 2h10a2.4 2.4 0 0 0 1.706-.706l3.588-3.588A2.4 2.4 0 0 0 21 16V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z\"/><path d=\"M15 22v-5a1 1 0 0 1 1-1h5\"/><path d=\"M8 2v4\"/><path d=\"M16 2v4\"/><path d=\"M3 10h18\"/>",
  "Layers": "<path d=\"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z\"/><path d=\"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12\"/><path d=\"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17\"/>",
  "ListPlus": "<path d=\"M16 5H3\"/><path d=\"M11 12H3\"/><path d=\"M16 19H3\"/><path d=\"M18 9v6\"/><path d=\"M21 12h-6\"/>",
  "ListTree": "<path d=\"M8 5h13\"/><path d=\"M13 12h8\"/><path d=\"M13 19h8\"/><path d=\"M3 10a2 2 0 0 0 2 2h3\"/><path d=\"M3 5v12a2 2 0 0 0 2 2h3\"/>",
  "CalendarClock": "<path d=\"M16 14v2.2l1.6 1\"/><path d=\"M16 2v4\"/><path d=\"M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5\"/><path d=\"M3 10h5\"/><path d=\"M8 2v4\"/><circle cx=\"16\" cy=\"16\" r=\"6\"/>",
  "Undo2": "<path d=\"M9 14 4 9l5-5\"/><path d=\"M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11\"/>",
  "Redo2": "<path d=\"m15 14 5-5-5-5\"/><path d=\"M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13\"/>",
  "WandSparkles": "<path d=\"m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72\"/><path d=\"m14 7 3 3\"/><path d=\"M5 6v4\"/><path d=\"M19 14v4\"/><path d=\"M10 2v2\"/><path d=\"M7 8H3\"/><path d=\"M21 16h-4\"/><path d=\"M11 3H9\"/>",
  "Save": "<path d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z\"/><path d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7\"/><path d=\"M7 3v4a1 1 0 0 0 1 1h7\"/>",
  "Download": "<path d=\"M12 15V3\"/><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><path d=\"m7 10 5 5 5-5\"/>",
  "Upload": "<path d=\"M12 3v12\"/><path d=\"m17 8-5-5-5 5\"/><path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/>",
  "Printer": "<path d=\"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\"/><path d=\"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6\"/><rect x=\"6\" y=\"14\" width=\"12\" height=\"8\" rx=\"1\"/>",
  "Network": "<rect x=\"16\" y=\"16\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"2\" y=\"16\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"9\" y=\"2\" width=\"6\" height=\"6\" rx=\"1\"/><path d=\"M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3\"/><path d=\"M12 12V8\"/>",
  "ListChecks": "<path d=\"M13 5h8\"/><path d=\"M13 12h8\"/><path d=\"M13 19h8\"/><path d=\"m3 17 2 2 4-4\"/><path d=\"m3 7 2 2 4-4\"/>",
  "CalendarOff": "<path d=\"M4.2 4.2A2 2 0 0 0 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 1.82-1.18\"/><path d=\"M21 15.5V6a2 2 0 0 0-2-2H9.5\"/><path d=\"M16 2v4\"/><path d=\"M3 10h7\"/><path d=\"M21 10h-5.5\"/><path d=\"m2 2 20 20\"/>",
  "Table2": "<path d=\"M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18\"/>",
  "Columns2": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M12 3v18\"/>",
  "Columns3": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M9 3v18\"/><path d=\"M15 3v18\"/>",
  "Text": "<path d=\"M21 5H3\"/><path d=\"M15 12H3\"/><path d=\"M17 19H3\"/>",
  "SlidersHorizontal": "<path d=\"M10 5H3\"/><path d=\"M12 19H3\"/><path d=\"M14 3v4\"/><path d=\"M16 17v4\"/><path d=\"M21 12h-9\"/><path d=\"M21 19h-5\"/><path d=\"M21 5h-7\"/><path d=\"M8 10v4\"/><path d=\"M8 12H3\"/>",
  "Link2": "<path d=\"M9 17H7A5 5 0 0 1 7 7h2\"/><path d=\"M15 7h2a5 5 0 1 1 0 10h-2\"/><line x1=\"8\" x2=\"16\" y1=\"12\" y2=\"12\"/>",
  "Route": "<circle cx=\"6\" cy=\"19\" r=\"3\"/><path d=\"M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15\"/><circle cx=\"18\" cy=\"5\" r=\"3\"/>",
  "ChartNoAxesGantt": "<path d=\"M6 5h12\"/><path d=\"M4 12h10\"/><path d=\"M12 19h8\"/>",
  "ListFilter": "<path d=\"M2 5h20\"/><path d=\"M6 12h12\"/><path d=\"M9 19h6\"/>",
  "FilterX": "<path d=\"M12.531 3H3a1 1 0 0 0-.742 1.67l7.225 7.989A2 2 0 0 1 10 14v6a1 1 0 0 0 .553.895l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .517-1.341l.427-.473\"/><path d=\"m16.5 3.5 5 5\"/><path d=\"m21.5 3.5-5 5\"/>",
  "Database": "<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5V19A9 3 0 0 0 21 19V5\"/><path d=\"M3 12A9 3 0 0 0 21 12\"/>",
  "Trash2": "<path d=\"M10 11v6\"/><path d=\"M14 11v6\"/><path d=\"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6\"/><path d=\"M3 6h18\"/><path d=\"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2\"/>",
  "ListCheck": "<path d=\"M16 5H3\"/><path d=\"M16 12H3\"/><path d=\"M11 19H3\"/><path d=\"m15 18 2 2 4-4\"/>",
  "Eraser": "<path d=\"M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21\"/><path d=\"m5.082 11.09 8.828 8.828\"/>",
  "Copy": "<rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/>",
  "PanelsTopLeft": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M3 9h18\"/><path d=\"M9 21V9\"/>",
  "GitCompare": "<circle cx=\"18\" cy=\"18\" r=\"3\"/><circle cx=\"6\" cy=\"6\" r=\"3\"/><path d=\"M13 6h3a2 2 0 0 1 2 2v7\"/><path d=\"M11 18H8a2 2 0 0 1-2-2V9\"/>",
  "TriangleAlert": "<path d=\"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3\"/><path d=\"M12 9v4\"/><path d=\"M12 17h.01\"/>",
  "Pencil": "<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\"/><path d=\"m15 5 4 4\"/>",
  "ChevronsUpDown": "<path d=\"m7 15 5 5 5-5\"/><path d=\"m7 9 5-5 5 5\"/>",
  "Users": "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/><path d=\"M16 3.128a4 4 0 0 1 0 7.744\"/><path d=\"M22 21v-2a4 4 0 0 0-3-3.87\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/>",
  "Wrench": "<path d=\"M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z\"/>",
  "Cog": "<path d=\"M11 10.27 7 3.34\"/><path d=\"m11 13.73-4 6.93\"/><path d=\"M12 22v-2\"/><path d=\"M12 2v2\"/><path d=\"M14 12h8\"/><path d=\"m17 20.66-1-1.73\"/><path d=\"m17 3.34-1 1.73\"/><path d=\"M2 12h2\"/><path d=\"m20.66 17-1.73-1\"/><path d=\"m20.66 7-1.73 1\"/><path d=\"m3.34 17 1.73-1\"/><path d=\"m3.34 7 1.73 1\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"8\"/>",
  "PackagePlus": "<path d=\"M12 22V12\"/><path d=\"M16 17h6\"/><path d=\"M19 14v6\"/><path d=\"M21 10.535V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.729l7 4a2 2 0 0 0 2 .001l1.675-.955\"/><path d=\"M3.29 7 12 12l8.71-5\"/><path d=\"m7.5 4.27 8.997 5.148\"/>",
  "CalendarPlus": "<path d=\"M16 19h6\"/><path d=\"M16 2v4\"/><path d=\"M19 16v6\"/><path d=\"M21 12.598V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8.5\"/><path d=\"M3 10h18\"/><path d=\"M8 2v4\"/>",
  "ClipboardList": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"/><path d=\"M12 11h4\"/><path d=\"M12 16h4\"/><path d=\"M8 11h.01\"/><path d=\"M8 16h.01\"/>",
  "Moon": "<path d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\"/>",
  "History": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/><path d=\"M12 7v5l4 2\"/>",
  "X": "<path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/>",
  "CircleCheck": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m9 12 2 2 4-4\"/>",
  "LogOut": "<path d=\"m16 17 5-5-5-5\"/><path d=\"M21 12H9\"/><path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\"/>",
  "Share2": "<circle cx=\"18\" cy=\"5\" r=\"3\"/><circle cx=\"6\" cy=\"12\" r=\"3\"/><circle cx=\"18\" cy=\"19\" r=\"3\"/><line x1=\"8.59\" x2=\"15.42\" y1=\"13.51\" y2=\"17.49\"/><line x1=\"15.41\" x2=\"8.59\" y1=\"6.51\" y2=\"10.49\"/>",
  "Mail": "<path d=\"m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7\"/><rect x=\"2\" y=\"4\" width=\"20\" height=\"16\" rx=\"2\"/>",
  "Check": "<path d=\"M20 6 9 17l-5-5\"/>",
  "Plus": "<path d=\"M5 12h14\"/><path d=\"M12 5v14\"/>",
  "SquarePen": "<path d=\"M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7\"/><path d=\"M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z\"/>",
  "Archive": "<rect width=\"20\" height=\"5\" x=\"2\" y=\"3\" rx=\"1\"/><path d=\"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8\"/><path d=\"M10 12h4\"/>",
  "Ellipsis": "<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/><circle cx=\"5\" cy=\"12\" r=\"1\"/>",
  "List": "<path d=\"M3 5h.01\"/><path d=\"M3 12h.01\"/><path d=\"M3 19h.01\"/><path d=\"M8 5h13\"/><path d=\"M8 12h13\"/><path d=\"M8 19h13\"/>",
  "PanelLeft": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M9 3v18\"/>",
  "ClipboardCopy": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/><path d=\"M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v4\"/><path d=\"M21 14H11\"/><path d=\"m15 10-4 4 4 4\"/>",
  "RefreshCw": "<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/><path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\"/><path d=\"M8 16H3v5\"/>",
  "FilePlus": "<path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\"/><path d=\"M14 2v5a1 1 0 0 0 1 1h5\"/><path d=\"M9 15h6\"/><path d=\"M12 18v-6\"/>",
  "FolderOpen": "<path d=\"m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2\"/>"
};
  const actions={
  "vastzetten": "LockClosed","lock": "LockClosed","sperren": "LockClosed","ontgrendelen": "LockOpen","unlock": "LockOpen","entsperren": "LockOpen",
  "projecten": "FolderKanban",
  "gantt": "ChartGantt",
  "diagram": "ChartGantt",
  "capaciteit": "ChartColumn",
  "personeelscapaciteit": "ChartColumn",
  "instellingen": "Settings",
  "algemeen": "Settings",
  "deelnemers & rechten": "ShieldCheck",
  "participants & permissions": "ShieldCheck",
  "teilnehmer & rechte": "ShieldCheck",
  "mensen & rechten": "ShieldCheck",
  "mensen uitnodigen": "UserPlus",
  "werknemer": "UserPlus",
  "uitnodigen": "UserPlus",
  "nieuw project": "FolderPlus",
  "project": "FolderPlus",
  "uren": "Clock3",
  "uurdetail": "Clock3",
  "uren per afdeling": "Clock3",
  "dag": "CalendarDays",
  "dag · 4 weken": "CalendarDays",
  "week": "CalendarRange",
  "week · 16 weken": "CalendarRange",
  "vrije periode": "CalendarRange",
  "maand": "Calendar",
  "maand · 1 jaar": "Calendar",
  "kalender": "Calendar",
  "vandaag": "CalendarCheck",
  "jaar": "CalendarFold",
  "fase": "Layers",
  "taak": "ListPlus",
  "taken & fasen": "ListTree",
  "planning": "CalendarClock",
  "na vandaag": "CalendarClock",
  "werkweek beheren": "CalendarClock",
  "ongedaan": "Undo2",
  "opnieuw": "Redo2",
  "genereer fasen": "WandSparkles",
  "revisie opslaan": "Save",
  "opslaan": "Save",
  "instellingen opslaan": "Save",
  "weergave opslaan": "Save",
  "uitvoer": "Download",
  "export csv": "Download",
  "selectie exporteren": "Download",
  "csv export": "Download",
  "csv": "Download",
  "exporteren": "Download",
  "import excel": "Upload",
  "logo uploaden": "Upload",
  "print": "Printer",
  "print a3": "Printer",
  "afdrukken": "Printer",
  "afdelingen": "Network",
  "open afdelingen": "Network",
  "alle afdelingen": "Network",
  "standaard taken": "ListChecks",
  "werk": "ListChecks",
  "niet werkbare dagen": "CalendarOff",
  "niet-werkbare dagen": "CalendarOff",
  "weekend": "CalendarOff",
  "tabel": "Table2",
  "tabellen": "Table2",
  "beide": "Columns2",
  "kolommen": "Columns3",
  "tekst balken": "Text",
  "weergave": "SlidersHorizontal",
  "afhankelijkheden": "Link2",
  "kritiek pad": "Route",
  "baseline": "ChartNoAxesGantt",
  "filters": "ListFilter",
  "filters wissen": "FilterX",
  "brondata": "Database",
  "alle bedrijfsgegevens": "Database",
  "verwijderde projecten": "Trash2",
  "selectie verwijderen": "Trash2",
  "zichtbare selecteren": "ListCheck",
  "selectie wissen": "Eraser",
  "selectie kopiëren": "Copy",
  "planbord": "PanelsTopLeft",
  "bedrijfsplanborden": "PanelsTopLeft",
  "wat-als-scenario": "GitCompare",
  "overbelaste weken": "TriangleAlert",
  "daguren wijzigen": "Pencil",
  "projecten uitklappen": "ChevronsUpDown",
  "werknemers": "Users",
  "medewerkers": "Users",
  "mensen": "Users",
  "mensen kiezen": "Users",
  "personeelsaanvragen": "Users",
  "middelen": "Wrench",
  "middelen kiezen": "Wrench",
  "machines": "Cog",
  "middel": "PackagePlus",
  "inplannen": "CalendarPlus",
  "werkvoorraad": "ClipboardList",
  "donkere modus": "Moon",
  "revisies": "History",
  "sluiten": "X",
  "annuleren": "X",
  "alles opgeslagen": "CircleCheck",
  "uitloggen": "LogOut",
  "delen": "Share2",
  "versturen": "Mail",
  "bevestigen": "Check",
  "toevoegen": "Plus",
  "bewerken": "SquarePen",
  "wijzigen": "SquarePen",
  "archiveren": "Archive",
  "meer": "Ellipsis",
  "more": "Ellipsis",
  "mehr": "Ellipsis",
  "plan": "CalendarPlus",
  "einplanen": "CalendarPlus",
  "lijst": "List",
  "list": "List",
  "liste": "List",
  "zijpaneel": "PanelLeft",
  "kopieer": "ClipboardCopy",
  "herberekenen": "RefreshCw",
  "opnieuw berekenen": "RefreshCw",
  "nieuw": "FilePlus",
  "new": "FilePlus",
  "neu": "FilePlus",
  "openen": "FolderOpen",
  "open": "FolderOpen",
  "öffnen": "FolderOpen",
  "timeline": "ChartGantt",
  "tijdlijn": "ChartGantt",
  "zeitachse": "ChartGantt",
  "hours": "Clock3",
  "stunden": "Clock3",
  "hour detail": "Clock3",
  "day": "CalendarDays",
  "tag": "CalendarDays",
  "woche": "CalendarRange",
  "month": "Calendar",
  "monat": "Calendar",
  "calendar": "Calendar",
  "year": "CalendarFold",
  "jahr": "CalendarFold",
  "projects": "FolderKanban",
  "projekte": "FolderKanban",
  "capacity": "ChartColumn",
  "kapazität": "ChartColumn",
  "employees": "Users",
  "people": "Users",
  "mitarbeiter": "Users",
  "departments": "Network",
  "abteilungen": "Network",
  "equipment": "Wrench",
  "betriebsmittel": "Wrench",
  "maschinen": "Cog",
  "general": "Settings",
  "allgemein": "Settings",
  "people & permissions": "ShieldCheck",
  "personen & rechte": "ShieldCheck",
  "people & rights": "ShieldCheck",
  "save revision": "Save",
  "revision speichern": "Save",
  "save view": "Save",
  "ansicht speichern": "Save",
  "opslaan als revisie": "Save",
  "table": "Table2",
  "tabelle": "Table2",
  "tables": "Table2",
  "both": "Columns2",
  "beides": "Columns2",
  "columns": "Columns3",
  "spalten": "Columns3",
  "view": "SlidersHorizontal",
  "ansicht": "SlidersHorizontal",
  "dependencies": "Link2",
  "abhängigkeiten": "Link2",
  "critical path": "Route",
  "kritischer pfad": "Route",
  "revisies openen / bekijken": "History",
  "output": "Download",
  "ausgabe": "Download",
  "geselecteerde versie printen": "Printer",
  "cancel": "X",
  "abbrechen": "X",
  "close": "X",
  "schließen": "X",
  "undo": "Undo2",
  "rückgängig": "Undo2",
  "redo": "Redo2",
  "wiederholen": "Redo2",
  "sign out": "LogOut",
  "log out": "LogOut",
  "abmelden": "LogOut",
  "planboard": "PanelsTopLeft",
  "planning board": "PanelsTopLeft",
  "plantafel": "PanelsTopLeft",
  "save settings": "Save",
  "einstellungen speichern": "Save",
  "new project": "FolderPlus",
  "neues projekt": "FolderPlus",
  "phase": "Layers",
  "task": "ListPlus",
  "aufgabe": "ListPlus",
  "generate phases": "WandSparkles",
  "phasen generieren": "WandSparkles",
  "planung": "CalendarClock",
  "tasks & phases": "ListTree",
  "aufgaben & phasen": "ListTree",
  "clear filters": "FilterX",
  "filter löschen": "FilterX"
};
  // Additional neutral outline shapes follow the same 24-pixel stroke system.
  const paths={
    ResourcePerson:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
    ResourceVehicle:'M2 5h12v12H2zM14 10h4l4 4v3h-8M8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    ResourcePackage:'M3 7l9-5 9 5v10l-9 5-9-5V7m0 0 9 5 9-5m-9 5v10M7 5l9 5',
    ResourceWorkplace:'M3 10h18v4H3zm2 4v7m14-7v7M7 3h10v7',
    ResourceNeutral:'M4 5h16v14H4zM8 9h8M8 13h4',
    LockClosed:'M5 10h14v12H5zM8 10V6a4 4 0 0 1 8 0v4M12 14v4',LockOpen:'M5 10h14v12H5zM8 10V6a4 4 0 0 1 8-1M12 14v4',
    SwapAxes:'M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4',
    orderBefore:'M15 5l-7 7 7 7',orderAfter:'M9 5l7 7-7 7',
    plus:'M5 12h14M12 5v14',
    task:'M3 5h16M3 12h8M3 19h12M18 9v8m-4-4h8',
    print:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11h1',
    history:'M3 5v6h6M3 11a9 9 0 1 1 2 7M12 7v5l3 2',
    export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
    invite:'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21v-2a6 5 0 0 1 12 0v2M16 5a4 4 0 0 1 0 7m1 3q5 0 5 6',
    settings:'M10 2h4l1 3 3 1 2-1 2 4-2 2v3l2 2-2 3-3-1-2 1-1 3h-4l-1-3-2-1-3 1-2-3 2-2v-3L2 9l2-4 2 1 3-1zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
    save:'M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-8h10v8',
    edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',
    delete:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
    duplicate:'M8 8h13v13H8zM4 16H3V3h13v1',
    up:'M12 20V4m-7 7 7-7 7 7',down:'M12 4v16m-7-7 7 7 7-7',
    indent:'M3 5h18M3 19h18M3 12h9m-4-4 4 4-4 4m8-6h5m-5 4h5',
    outdent:'M3 5h18M3 19h18M3 12h9M7 8l-4 4 4 4m9-6h5m-5 4h5',
    search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
    filter:'M3 4h18l-7 8v7l-4 2v-9z',
    star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'
  };
  const labels=[
    ['task',/^(taak|task|aufgabe|nieuwe taak|new task|neue aufgabe)$/],
    ['plus',/^(nieuw project|new project|neues projekt|fase|phase|toevoegen|add|hinzufügen|nieuwe regel|new row|neue zeile)$/],
    ['print',/^(afdrukken|print|drucken|afdrukvoorbeeld|print preview|druckvorschau)$/],
    ['history',/^(revisies?|revisions?|revisionen|geschiedenis|history|verlauf)$/],
    ['export',/^(exporteren|export|exportieren|downloaden|download|herunterladen|excel|pdf)$/],
    ['calendar',/^(kalender|calendar|vandaag|today|heute)$/],
    ['invite',/^(mensen uitnodigen|uitnodigen|invite people|invite|einladen|personen einladen|delen|share|teilen)$/],
    ['settings',/^(instellingen|settings|einstellungen|beheer|management|verwaltung)$/],
    ['save',/^(opslaan|save|speichern|wijzigingen opslaan|save changes|änderungen speichern)$/],
    ['edit',/^(bewerken|wijzigen|edit|bearbeiten)$/],
    ['delete',/^(verwijderen|delete|remove|löschen)$/],
    ['duplicate',/^(dupliceren|duplicate|duplizieren|kopiëren|copy|kopieren)$/],
    ['search',/^(zoeken|search|suchen)$/],
    ['filter',/^(filters?|filters wissen|clear filters|filter löschen)$/]
  ];
  const byId={addTaskBtn:'task',mobileAddTask:'task',addPhaseBtn:'plus',newProject:'plus',mobileNewProject:'plus',printBtn:'print',revisionsBtn:'history',exportBtn:'export',calendarBtn:'calendar',saveRevisionBtn:'save',globalSave:'save',npSave:'save',quickR03:'star'};
  // Keep the stable icon identifiers used by existing controls.
  const aliases={save:shapes.Save,print:shapes.Printer,task:shapes.ListPlus,history:shapes.History,export:shapes.Download,calendar:shapes.Calendar};
  Object.assign(shapes,aliases);
  const css=Object.entries({...paths,...shapes}).map(([name,d])=>{
    const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g stroke="black" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none">'+(Object.hasOwn(shapes,name)?d:'<path d="'+d+'"/>')+'</g></svg>';
    return '[data-cws-icon="'+name+'"]{--r03-mask:url("data:image/svg+xml,'+encodeURIComponent(svg)+'")}';
  }).join('')+`
    .dp-header [data-action="more-r05"]{display:none!important}
    @media screen and (max-width:600px){
      .dp-header [data-action="more-r05"]{display:inline-flex!important}
      .dp-header:not(.more-open) .dp-toolbar :is([data-action="staff-requests"],[data-action="employee-manager"],[data-action="add-person"],[data-action="resource-manager"],[data-action="add-resource"],[data-action="save-view"],[data-action="company-boards"],[data-action="print"],[data-action="export-csv"],[data-dp="preset"],a.dp-btn){display:none!important}
    }
    @media screen and (min-width:1051px){
      .dp-header .dp-toolbar,.dp-header .dp-lenses,.dp-header .dp-scales{gap:4px}
      .dp-header .dp-btn{padding-inline:6px;gap:3px}
      .dp-header .dp-btn[data-cws-icon]::before{margin:0}
    }
    @media screen {
      .dp-header .dp-toolbar,.dp-header .dp-scales,.dp-header .dp-lenses{flex-wrap:wrap}
      .r02-segments [data-cws-icon],.mobile-gantt-segments [data-cws-icon],.segmented [data-cws-icon]{width:auto;white-space:nowrap}
      #ganttToolbar #newProject[data-cws-icon] > span[aria-hidden="true"],#mobileNewProject[data-cws-icon] > span[aria-hidden="true"]{display:none!important}
      @media(min-width:1200px){
        html body #ganttToolbar .r13-toolbar-group .btn[data-cws-icon]{padding-inline:7px!important;gap:3px!important}
        html body #ganttToolbar .r13-toolbar-group .btn[data-cws-icon]::before{margin-right:1px!important}
      }
      .r13-history-controls::before{content:attr(data-scope-label);font-size:11px;color:#496481}
      html body #ganttToolbar #revisionsBtn + details.r05-revision-menu > summary.btn{font-size:0!important;padding:0 7px!important;min-width:28px}
      html body #ganttToolbar #revisionsBtn + details.r05-revision-menu > summary.btn:before{display:none!important}
      html body #ganttToolbar #revisionsBtn + details.r05-revision-menu > summary.btn:after{font-size:13px!important;content:"▾"!important;display:inline-block!important;margin:0!important}
      #revisionsBtn:has(+.r05-revision-menu){margin-right:-5px}
      @media(max-width:760px){html body #ganttToolbar #revisionsBtn + details.r05-revision-menu > summary.btn{min-width:44px;min-height:44px}}

      .dp-header [data-r03-save]{background:#176be8;color:white;border-color:#176be8}
      [data-cws-icon]::before{content:"";display:inline-block;width:16px;height:16px;flex:0 0 16px;vertical-align:-3px;background:currentColor;mask:var(--r03-mask) center/contain no-repeat;margin-inline-end:4px;pointer-events:none}
      .r03-resource-icon{display:inline-block;width:16px;height:16px;margin-inline-end:5px;vertical-align:-2px;pointer-events:none}.r03-resource-icon::before{margin:0}
      [data-cws-icon][data-compact]{font-size:0!important}
      [data-cws-icon][data-compact]::before{margin:0;width:14px;height:14px;flex-basis:14px}
      button:is(#newProject,#mobileNewProject,#addTaskBtn,#mobileAddTask,#addPhaseBtn):not(:disabled){background:#176be8!important;border-color:#176be8!important;color:white!important}
      button:is(#newProject,#mobileNewProject,#addTaskBtn,#mobileAddTask,#addPhaseBtn):not(:disabled):hover{background:#1255ae!important}
      [data-cws-icon]:focus-visible{outline:2px solid #2280de;outline-offset:2px}
    }
    @media screen and (pointer:coarse),screen and (max-width:760px){
      .dp-subnav{overflow-x:auto}
      button[data-cws-primary],button[data-cws-icon]:not([data-compact]){min-height:44px}
      button[data-cws-icon][data-compact]:not(.iconbtn){min-width:44px;min-height:44px}
      .dp-header button,.mobile-gantt-segments button,.cap-mobile-modebar button{min-width:44px;min-height:44px}
      .dp-header .dp-toolbar,.dp-header .dp-lenses,.dp-header .dp-scales,.mobile-gantt-segments{flex-wrap:wrap}
      .dp-header .dp-btn[data-cws-icon]::before{margin:0}
    }
    /* R06: size command surfaces only. Leave row geometry, print and hidden states intact. */
    @media screen {
      :root { --cws-command-h:32px; --cws-command-gap:8px }
      html body:not(.printing) :is(.pa-actions,.dp-groupbar,.r02-module-actions,.r02-project-actions,.admin-data-actions,.cap-toolrow,.dp-header .dp-toolbar,.dp-header .dp-lenses,.dp-header .dp-scales,.dp-header .dp-departments,.r02-settings-main-tabs,.table-toolbar,.cws-modal-actions,.mobile-card-actions){
        gap:var(--cws-command-gap)!important; align-items:center!important
      }
      html body:not(.printing) :is(.r02-module-actions,.r02-project-actions,.admin-data-actions,.cap-toolrow,.cap-planning-tabs,.cap-mobile-tools,.dp-header,.r02-settings-main-tabs,.table-toolbar,.cws-modal-actions,.mobile-search-card,.mobile-card-actions,.mobile-status-chips,.r02-settings-card,.mobile-gantt-head,.mobile-projects-actions,.tabs,#ganttToolbar,.r02-project-access,.gantt-project-access) :is(button,.btn,select,input[type=search],input[type=date],.dp-btn,summary.btn):not(.iconbtn,.bar,.project-result,.dp-icon-btn,.dp-grip,.cap-cell-value){
        box-sizing:border-box!important;min-height:var(--cws-command-h)!important;height:auto!important;align-items:center!important;justify-content:center;line-height:1.25!important
      }
      html body:not(.printing) #ganttToolbar :is(.r13-toolbar-group,.r13-context-filters,.r02-toolbar-row,.gantt-toolbar-choice){gap:8px!important;align-items:center!important}
      html body:not(.printing) #ganttToolbar #projectSearch{height:var(--cws-command-h)!important}
      html body:not(.printing) #ganttToolbar .r13-context-filters{flex-wrap:wrap;flex:1 1 715px!important}
      html body:not(.printing) #ganttToolbar .r13-context-filters #projectPicker{flex:2 1 178px;min-width:0}
      html body:not(.printing) #ganttToolbar .r13-context-filters :is(#deptSel,#resourceSel){flex:1 1 115px;width:115px!important;min-width:0}
      html body:not(.printing) #ganttToolbar #resetR03{flex:0 0 auto;width:auto!important}
      html body:not(.printing) #ganttToolbar #revisionsBtn+.r05-revision-menu{margin-left:-3px}
      html body:not(.printing) #ganttToolbar .r13-period-controls{flex-wrap:wrap}
      html body:not(.printing) :is(.dp-header .dp-toolbar,.dp-header .dp-departments,.dp-header .dp-scales,.r02-project-actions,.cap-toolrow,.cap-planning-tabs,.r02-settings-main-tabs){flex-wrap:wrap!important}
      html body:not(.printing) .dp-header .dp-scales{overflow:visible!important}
      html body:not(.printing) .dp-header :is(.dp-btn,button){white-space:normal!important;line-height:1.25}
      html body:not(.printing) .dp-header [data-hour-r04]{border:1px solid #b5cbe6;border-radius:6px;color:inherit;background:transparent;padding:0 9px;cursor:pointer;font:inherit}
      html body:not(.printing) :is(.r02-project-actions,.dp-header,.cap-tools,.r02-settings-main-tabs,#ganttToolbar) button[data-cws-icon]:not([data-compact])::before{margin-inline-end:4px!important;vertical-align:-3px}
      html body:not(.printing) :is(.r02-project-actions,.cap-toolrow,.r02-settings-main-tabs,.dp-header) button[data-cws-icon]{column-gap:2px!important}
    }
    @media screen and (min-width:901px){html body:not(.printing) #ganttToolbar .r13-context-filters:not([hidden]){display:flex!important}}
    @media screen and (max-width:760px),screen and (pointer:coarse){
      :root{--cws-command-h:44px}
      html body:not(.printing) :is(.mobile-gantt-head,.mobile-projects-actions,.cap-mobile-period,.mobile-card-actions) button{min-width:44px!important}
      html body:not(.printing) :is(#mobileNewProject,#mobileProjectSel,#mobileGanttMore,.mobile-search-card input){height:44px!important}
    }
    @media screen and (min-width:761px) and (pointer:fine){
      html body:not(.printing) :is(.r02-project-actions,.pa-actions,.r02-settings-main-tabs,.dp-groupbar,.tabs,.cws-selection-bar) :is(button.btn,button,input[type=search]){min-height:32px!important;padding-block:4px!important;line-height:1.25!important}
    }
    @media screen and (max-width:760px){
      html body:not(.printing) #settingsHome,html body:not(.printing) #settingsHome :is(.r02-settings-secondary,.r02-settings-card,.r02-settings-row,label,select,input:not([type=checkbox])){min-width:0!important;max-width:100%!important;box-sizing:border-box}
      html body:not(.printing) #settingsHome{grid-template-columns:minmax(0,1fr)!important}
      html body:not(.printing) #settingsHome .r02-settings-row{display:flex;flex-wrap:wrap;gap:8px}
      html body:not(.printing) #settingsHome .r02-settings-row label{flex:1 1 152px}
      html body:not(.printing) .dp-header .dp-toolbar:has(>[data-dp=date]){
        display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px!important
      }
      .dp-header .dp-toolbar:has(>[data-dp=date]) :is(h2,.dp-scales){grid-column:1/-1}
      .dp-header .dp-toolbar:has(>[data-dp=date]) [data-action=custom-range],.dp-header .dp-toolbar:has(>[data-dp=date]) [data-action=today]{grid-column:span 3}
      html body:not(.printing) .dp-header .dp-toolbar [data-dp=date]{grid-column:span 4;width:100%!important;min-width:0}
      .dp-header .dp-toolbar:has(>[data-dp=date]) [data-action=add-assignment]{grid-column:1/-1}
      .dp-header .dp-toolbar:has(>[data-dp=date]) :is([data-action=prev],[data-action=next]){min-width:0!important;width:100%}
      html body:not(.printing) .cap-mobile-card-footer button{min-height:44px!important}

      html body:not(.printing) :is(.r02-settings-main-tabs,.mobile-status-chips,.cap-planning-tabs,.dp-header .dp-scales,.dp-header .dp-departments){height:auto!important;max-height:none!important;align-items:stretch!important;white-space:normal!important;flex-wrap:wrap!important}
      html body:not(.printing) .r02-settings-main-tabs button{flex:1 1 108px!important;padding-inline:5px!important;white-space:normal!important}
      html body:not(.printing) .cap-planning-tabs :is(button,span){flex:1 1 auto!important;min-width:0!important;padding-inline:5px!important;text-align:center;white-space:normal!important}
      html body:not(.printing) .mobile-status-chips{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px!important}
      html body:not(.printing) .mobile-status-chips button{width:100%!important}
      html body:not(.printing) .dp-board .dp-header .dp-scales{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));width:100%!important}
      html body:not(.printing) .dp-board .dp-header .dp-scales button{width:100%!important;min-width:0!important;white-space:normal!important;padding-inline:3px!important}
      html body:not(.printing) .dp-header .dp-scales [data-hour-r04]{grid-column:1/-1}
      html body:not(.printing) .dp-header .dp-subnav{flex-wrap:wrap!important;gap:6px!important}
      html body:not(.printing) .dp-header .dp-departments{overflow:visible!important}
    }
    @media screen and (min-width:1051px){
      html body:not(.printing) .dp-header .dp-toolbar .dp-search{flex:1 1 152px!important;width:152px!important;min-width:130px!important;max-width:340px}
      html body:not(.printing) .dp-header .dp-toolbar .dp-select{max-width:148px}
      html body:not(.printing) .dp-header .dp-toolbar .dp-btn{padding-inline:5px!important}
      html body:not(.printing) .dp-header .dp-toolbar{margin-block:4px!important}
      html body:not(.printing) .dp-header .dp-toolbar .dp-grow{min-width:0}
    }
    @media screen and (min-width:761px){
      html body:not(.printing) .dp-board .dp-header{max-height: min(33vh,320px);overflow:auto;flex-shrink:1}
      html body:not(.printing) .dp-board .dp-header:has(.dp-filters:not([hidden])){max-height:44vh}
    }

@media screen and (min-width:761px) and (max-height:800px){html body.capacity-r02:not(.cap-printing) .cap-tools{padding-bottom:2px!important} html body.capacity-r02:not(.cap-printing) .cap-toolrow{padding-block:0!important}}

    @media screen and (min-width:900px) and (min-height:580px){
      .dp-board .r02-split-pane .r02-pane-controls{min-height:60px;padding-block:4px}
      .dp-board .r02-split-pane h3{padding-block:6px}
      .dp-calendar .dp-dated-grip{scroll-margin-block:86px}
    }
`;
  const resourceIcons=Object.freeze({employee:'ResourcePerson',person:'ResourcePerson',medewerker:'ResourcePerson',team:'Users',crew:'Users',equipment:'ResourcePackage',machine:'Cog',tool:'Wrench',vehicle:'ResourceVehicle',workspace:'ResourceWorkplace',room:'ResourceWorkplace',space:'ResourceWorkplace',consumable:'ResourcePackage',material:'ResourcePackage',document:'Text',service:'ResourceNeutral',external:'ResourcePerson',project:'FolderKanban',task:'ListChecks',text:'Text',unassigned:'UserPlus'});
  const actionIcons=Object.freeze({'share-board':'Share2',share:'Share2','company-boards':'PanelsTopLeft','my-planning':'CalendarCheck','manual-save':'Save',undo:'Undo2',redo:'Redo2',print:'Printer','print-selection':'Printer','export-csv':'Download','employee-manager':'Users','resource-manager':'Wrench','add-person':'UserPlus','add-resource':'PackagePlus','resource-details':'Pencil','staff-requests':'Users','save-view':'Save','manage-views':'SlidersHorizontal',columns:'Columns3',filters:'ListFilter','custom-range':'CalendarRange','add-assignment':'CalendarPlus','add-day':'CalendarPlus','view-fullscreen':'PanelsTopLeft','axis-swap':'SwapAxes','swap-axis':'SwapAxes'});
  const workIcons=Object.freeze({add:'ListPlus',edit:'FolderOpen',field:'Columns3',print:'Printer',export:'Download',menu:'Ellipsis',schedule:'CalendarPlus','project-split':'GitCompare',previous:'orderBefore',next:'orderAfter',cancel:'X'});
  const selector='button,a.btn,[role=button],summary.btn,iframe,#storagePill,[data-resource-icon]';
  const installed=new WeakSet();
  function install(doc){
    if(!doc?.body||installed.has(doc))return;
    installed.add(doc);
    const style=doc.createElement('style');style.textContent=css;doc.head.append(style);
    function apply(b){
      if(b.hasAttribute('data-resource-icon')){
        const type=b.getAttribute('data-resource-icon');
        b.dataset.cwsIcon=Object.hasOwn(resourceIcons,type)?resourceIcons[type]:'ResourceNeutral';
        b.classList.add('r03-resource-icon');b.setAttribute('aria-hidden','true');return;
      }
      if(b.tagName==='IFRAME'){
        if(b.id!=='appFrame')return;
        const load=()=>{try{install(b.contentDocument);}catch{}};
        b.addEventListener('load',load);load();return;
      }
      if(b.querySelector('svg,img')||b.matches('[data-cws-icon],.bar,.dp-axis-cell,.cap-cell-value'))return;
      const text=b.textContent.trim(),name=b.getAttribute('aria-label')||b.title||text;
      if(!name||name.length>100)return;
      const compact=b.matches('.iconbtn,[aria-label]')&&!/[a-zÀ-ž]{2}/i.test(text);
      const action=b.dataset.action||b.dataset.act;
      const key=text.replace(/^[+◷↶]\s*/,'').replace(/\s*↷$/,'').replace(/\s*▾$/,'').trim().toLowerCase();
      const translated=b.getAttribute('data-cws-i18n')?.toLowerCase();
      const explicit=Object.hasOwn(actions,key)?actions[key]:Object.hasOwn(actions,translated)?actions[translated]:null;
      const isContent=b.matches('.name,.bar')||b.closest('tbody,.dp-timeline,.gantt-row,.dp-underlists,[data-assignment-id]')||b.matches('[data-department],[data-project-id],.dp-block,.project-result');
      if(!b.title && b.getAttribute('aria-label') && compact)b.title=b.getAttribute('aria-label');
      const fixed=Object.hasOwn(byId,b.id)?byId[b.id]:Object.hasOwn(actionIcons,action)?actionIcons[action]:Object.hasOwn(workIcons,b.dataset.workAct)?workIcons[b.dataset.workAct]:b.hasAttribute('data-scale')?({detail:'Clock3',day:'CalendarDays',week:'CalendarRange',month:'Calendar'})[b.dataset.scale]:null;
      const icon=(fixed!=='plus' && fixed) || (!isContent && !compact && explicit) || fixed||(compact&&Object.hasOwn(paths,action)?action:labels.find(([,re])=>re.test((text||name).replace(/^[+＋]\s*/,'').trim().toLowerCase()))?.[0]);
      if(!icon)return;
      if(icon==='SwapAxes'&&/^⇄/.test(text)&&b.childNodes.length===1&&b.firstChild.nodeType===3)b.firstChild.nodeValue=text.replace(/^⇄\s*/,'');
      if(/^[↶◷]|↷$/.test(text)){
        if(b.childNodes.length!==1||b.firstChild.nodeType!==3)return;
        b.firstChild.nodeValue=text.replace(/^[↶◷]\s*/,'').replace(/\s*↷$/,'');
      }
      if(!b.title)b.title=name;
      if(b.matches('[data-hour-r04]'))b.title=({en:'Hourly schedule by task and resource',de:'Stundenplan nach Aufgabe und Ressource'})[doc.documentElement.lang]||'Uren per taak, medewerker en middel';
      if(compact||b.id==='quickR03')b.dataset.compact='';
      if(/^\+/.test(text)&&icon==='plus'){b.dataset.cwsPrimary='';return;}
      if(/^\+/.test(text)&&b.childNodes.length===1&&b.firstChild.nodeType===3){
        if(icon!=='task' && !b.hasAttribute('aria-label'))b.setAttribute('aria-label',text);
        const plus=doc.createElement('span');plus.hidden=true;plus.textContent='+';
        b.replaceChildren(plus,doc.createTextNode(text.slice(1)));
      }
      b.dataset.cwsIcon=icon;
    }
    function scan(n){if(n.nodeType!==1)return;if(n.shadowRoot)attachHours(n);if(n.matches(selector))apply(n);n.querySelectorAll(selector).forEach(apply);}
    // The hour editor uses its own style tree. Only decorate its controls.
    function attachHours(host){
      const tree=host.shadowRoot;
      if(!tree||installed.has(tree)||!tree.querySelector('dialog .grid'))return;
      installed.add(tree);
      tree.append(style.cloneNode(true));
      tree.querySelectorAll('header button,form button').forEach(apply);
      new MutationObserver(changes=>{
        for(const m of changes)for(const n of m.addedNodes)if(n.nodeType===1&&n.closest('form'))scan(n);
      }).observe(tree,{childList:true,subtree:true});
    }
    scan(doc.body);
    new MutationObserver(changes=>{for(const m of changes)for(const n of m.addedNodes)scan(n);}).observe(doc.documentElement,{childList:true,subtree:true});
  }
  install(document);
})();
