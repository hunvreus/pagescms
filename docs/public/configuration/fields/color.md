---
title: Color
description: Pick a color or enter a value in HEX, RGB, HSL, HSV, OKLCH or OKLAB.
---

Select the swatch to open the picker, or type a color into the field. In supported browsers, the eyedropper samples a color from your screen.

Use the format menu beside the value to switch between HEX, RGB, HSL, HSV, OKLCH and OKLAB. Switching formats leaves the file unchanged. When you edit a color, Pages CMS converts it to the field’s configured format.

```yaml
- name: accent
  label: Accent color
  type: color
  default: 'oklch(0.6 0.15 210)'
  options:
    format: oklch
    alpha: true
    presets:
      - '#F47D42'
      - 'rgb(0 0 255 / 50%)'
      - '#10B981'
```

In this example, select **HEX** and choose the blue preset. The field displays `#0000FF80`. Save the file and check that `accent` contains an `oklch(... / 0.5)` string.

## Options

- `format` sets the saved format and the initial display. It defaults to `hex`. Choose a format that matches your existing values. Changing the configuration does not convert existing values. A value in another format can prevent saving until you convert it.
- `alpha` defaults to `false`. Set it to `true` to show the opacity slider and accept colors with opacity.
- `presets` adds suggested swatches. Mix any of the supported formats. Presets with opacity require `alpha: true`. Editors can still choose other colors.

## Saved values

The field stores a string. These examples show red at 50% opacity, rounded to the nearest byte for HEX.

| Format  | Example                                 |
| ------- | --------------------------------------- |
| `hex`   | `#FF000080`                             |
| `rgb`   | `rgb(255 0 0 / 0.5)`                    |
| `hsl`   | `hsl(0 100% 50% / 0.5)`                 |
| `hsv`   | `hsv(0 100% 100% / 0.5)`                |
| `oklch` | `oklch(0.62796 0.25768 29.23389 / 0.5)` |
| `oklab` | `oklab(0.62796 0.22486 0.12585 / 0.5)`  |

Opaque colors omit the opacity component. HEX uses six digits, plus two optional digits from `00` (transparent) to `FF` (opaque). Quote hex values in YAML because an unquoted `#` starts a comment.

Use HSV only if your site can process `hsv()` strings. CSS has no `hsv()` function. The swatch and visual picker use sRGB, so colors outside that range can look different. To keep a wide-gamut color, set `format` to `oklch` or `oklab` and enter the value directly. Saving in HEX, RGB, HSL or HSV limits the color to sRGB.
