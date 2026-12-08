# Website design brief

Use this brief for the existing Aurelle apartment website and the Lovable-based client kit. Read `REFERENCE_PLAYBOOK.md` before changing the visual direction, `EFFECTS_STANDARD.md` before adding any light, motion or texture effect, and use `REVIEW_CHECKLIST.md` to close the pass.

## Start with the current build

Open the actual pages on `my-local-work`, confirm the branch and working tree, and capture the tower hero, residences, and studio project page at desktop and mobile widths. Read `BRIEF.md`, the current route structure, and the `property.json` and `site.json` data before editing. Use the branch or equivalent checkout the project currently uses. Preserve concurrent edits and existing project conventions. The last handoff reports a working tour and studio sample, so start with the smallest changes that improve the experience.

Keep the existing stack. Reuse the present navigation, forms, data model, and motion tooling when they support the design. Compare candidate changes in a working page before adding a template, dependency, or generated asset. Review the actual hero image and a real project page before deciding the type, spacing, and color system.

## Aurelle apartment website

Use approved architecture, interior images, and floor plans as the visual source. Establish a quiet editorial system with one display face, one readable supporting face, and a small palette sampled from the tower materials. Let the building fill the hero, with one clear title and **Explore residences**. Keep **Inquire** reachable from navigation. Each additional heading should explain a different aspect of the property. Cut duplicate labels, filler adjectives, and generic amenity cards.

Use this chapter sequence and preserve any equivalent working routes:

1. **Arrival.** Establish the real tower silhouette and street entrance. Show the project name and verified place information.
2. **Architecture.** Let one slow scroll-linked camera movement reveal the façade or building detail, then settle on a readable image and a short explanation. Keep the same tower geometry across shots.
3. **Residences.** Bring the camera to a stable elevation. Make floor and residence choices operable by keyboard and touch. Where inventory is available, show the actual plans and relevant facts, such as beds, area, and availability. Match any prices to the approved data.
4. **Life in the building.** Show approved interiors, amenities, and neighborhood imagery with specific captions. Match floor-plan views to the correct residence when the media is unit-specific.
5. **Inquiry.** Carry the chosen residence into the form. Use **Download brochure** when `site.brochure.href` points to the approved PDF. Use a direct inquiry when the brochure is pending.

Treat the move from the tower view to the residence explorer as the main interaction. Retain native scrolling and direct navigation to Residences and Inquire. Use a static media fallback for reduced motion and a lighter experience on mobile. Hold the same visual anchors through camera turns and check the slow, reversed, and fast scroll paths. When a visitor opens the explorer from the tour, **Close** and **Back to tower** should return them to the same chapter and restore the selection when possible. Direct explorer visits use its own overview.

Use approved property data before presenting a real listing. Keep Aurelle sample data and drawn plans clearly identifiable as demo material when shown. Tag missing client inputs in the handoff so they can be replaced through the current data and asset files.

## Premium client website kit

Use an existing Lovable template only when it solves a concrete page or component need. Extract its reusable composition and fit it into the project’s existing stack and brand. Choose the visual system from the client’s work, photos, and type direction. Give a design studio and a property client distinct art direction even when they share navigation, forms, or an image component.

Build the homepage around what the client does, for whom, and one next action. Show selected projects before a long service list when the projects explain the work better. Use real headlines and role descriptions on project cards. Each case study should show the brief, the work, the client’s role, and the outcome where it is documented. A good image caption, a real deliverable, or a measured result can carry that section.

Choose one signature treatment per key scene from the eight-effect library in `EFFECTS_STANDARD.md`, art-directed from the client's own material, and write its record in the client's brief before building. Choose one interaction that helps a visitor understand the work. Use a before-and-after slider only with real photos taken from the same position. Consider a project gallery, a process timeline, or a material comparison when those are a better fit. Keep all primary reading, links, and form actions available at small widths and without motion.

Keep branding, approved images, copy, navigation, and inquiry destinations editable through `site.json` and existing project configuration. Verify the inquiry flow in the configured test environment. The handoff reports the studio sample form works locally and needs a kit redeploy. Treat production form activation and pricing deployment as pending approval.

## Spend time on what visitors see first

In the first pass, finish one desktop and one mobile version of the tower hero, the residence selection and return flow, and the client homepage-to-case-study path. Reuse approved assets before commissioning media. A new effect or asset earns its place when it resolves a concrete visual or navigation problem in these screens. Record open content needs and share the review build before a push or deploy.
