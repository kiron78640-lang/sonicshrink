# SonicShrink spatial workspace

Generated with UI UX Pro Max, upstream nextlevelbuilder/ui-ux-pro-max-skill at 8509e35. Query “creative media editor workspace spatial UI liquid glass minimal indigo”, motion 3, density 6. The generator matched an unrelated hospitality category. Retain the Liquid Glass material, blue and neutral palette, spacing and accessibility guidance. Override its marketing page pattern and gold accent for a media editing workspace.

## Product rules

- Use local Inter, Plus Jakarta Sans and Noto Sans Bengali. Keep the SonicShrink mark and original tool hues. Action surfaces use the blue below with white text. The hero and directory banners use indigo with static line art.
- Desktop uses a collapsible rail, contextual tools, canvas, settings and a quick actions grid. Phones use the launch strip, two columns, single-column editors and bottom navigation.
- Main foreground #182449 on #F8FAFC. Dark foreground #EFF4FF on #090F21. Keyboard rings use --focus. Keep mobile actions at least 44px high and scroll long controls rather than shrinking their text.
- Use short transform transitions, reduced motion and static art on light devices. Load RDN and TensorFlow only after an explicit upscale action. Verify outputs in both themes.
- Source of truth for implementation is spatial.css loaded after glass.css and studio.css.

## Generator excerpts

### Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#1E3A8A` | `--color-primary` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Secondary | `#3B82F6` | `--color-secondary` |
| On Secondary | `#000000` | `--color-on-secondary` |
| Background | `#F8FAFC` | `--color-background` |

### Spacing Variables

*Density: 6/10 — Standard*

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

## Style Guidelines

**Style:** Liquid Glass

**Keywords:** dynamic material, optical glass, translucency, lensing, refraction, fluid morphing, system navigation

**Best For:** Apple-platform navigation, controls, and system-aligned app chrome

**Key Effects:** Lensing and refraction, adaptive translucency, and fluid morph transitions aligned to Apple platform behavior

## Pre-Delivery Checklist

Before delivering any UI code, verify:

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from consistent icon set (Heroicons/Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (150-300ms)
- [ ] Light mode: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed navbars
- [ ] No horizontal scroll on mobile
