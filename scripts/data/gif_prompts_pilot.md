# Pilot prompts for exercise GIF frames (Gemini / Nano Banana)

## How to use
1. Open a **new chat per exercise**.
2. Paste the **STYLE PROMPT** + the **Frame A** prompt. Generate.
3. In the same chat, send the **Frame B** prompt ("Edit the same image: ..."). This keeps the same character, camera and background.
4. Save as `<key>_a.png` and `<key>_b.png` (key = the `key` column in `exercises_missing_gif.csv`).
5. Check: correct body position, correct side/limb, no extra fingers/limbs, same framing in A and B.

## STYLE PROMPT (paste at the start of every Frame A prompt)
```
Clean flat vector illustration of a fitness instruction pose. One adult athletic person with a neutral
featureless face, short dark hair, wearing a plain fitted teal t-shirt, dark grey shorts and white
sneakers. Pure white background, no text, no logos, no props unless specified, no shadows except a
soft floor shadow. Full body visible, side view (camera fixed at the same distance and angle), centered
in a square 1:1 frame. Anatomically accurate joint angles, correct limb count, simple shapes, consistent
line weight, soft muted colors with the target muscles subtly highlighted in orange.
```

---

## 1. clamshells (side-lying rehab)
**Frame A:**
`[STYLE] Pose: lying on the right side on a thin yoga mat, hips bent about 45 degrees, knees bent about 90 degrees and stacked together, feet together, head resting on the lower arm, top hand on the hip. Gluteus medius on the top hip highlighted in orange.`

**Frame B (same chat):**
`Edit the same image: keep everything identical, but the top knee is lifted upward about 30 cm, opening like a clamshell, while the feet stay touching each other and the pelvis stays still and stacked.`

## 2. bird_dog (quadruped core/back)
**Frame A:**
`[STYLE] Pose: on all fours on a yoga mat, hands directly under shoulders, knees directly under hips, neutral flat spine, head in line with the spine, eyes looking at the floor. Core and lower back muscles highlighted in orange.`

**Frame B (same chat):**
`Edit the same image: keep everything identical, but extend the right arm straight forward and the left leg straight back, both parallel to the floor, forming one straight line from fingertips to heel; spine stays flat, hips level, no rotation.`

## 3. kneeling_hip_flexor_stretch
**Frame A:**
`[STYLE] Pose: half-kneeling lunge on a yoga mat, left knee on the floor, right foot flat forward with the right knee bent 90 degrees above the ankle, torso upright, hands on the hips, pelvis neutral. Left hip flexor highlighted in orange.`

**Frame B (same chat):**
`Edit the same image: keep everything identical, but shift the hips slightly forward, tuck the pelvis under (posterior tilt) and raise the left arm straight overhead, leaning slightly to the right, showing a stretch along the front of the left hip.`

## 4. sit_to_stand (functional, chair)
**Frame A:**
`[STYLE] Pose: sitting upright on the front edge of a simple plain wooden chair (the only prop), feet flat on the floor shoulder-width apart, knees at 90 degrees, arms crossed over the chest, back straight. Quadriceps and glutes highlighted in orange.`

**Frame B (same chat):**
`Edit the same image: keep everything identical, but the person is now standing fully upright next to the chair, hips and knees extended, arms still crossed over the chest, feet in the same place.`

## 5. wall_angels (posture, mobility)
**Frame A:**
`[STYLE] Use front view instead of side view. Pose: standing with the back, head and buttocks touching a plain light grey wall, feet 15 cm from the wall, elbows bent 90 degrees at shoulder height with the backs of the hands and forearms touching the wall (goalpost position). Mid-back and shoulder blade muscles highlighted in orange.`

**Frame B (same chat):**
`Edit the same image: keep everything identical, but slide both arms straight up the wall overhead into a "Y" shape, forearms and hands still touching the wall, back still flat against the wall.`

---

## What to send back
Drop the 10 files in a folder (e.g. `scripts/data/pilot/`) and tell me. I will build the looping GIF/WebP, check size and quality, and then we decide on the style before generating prompts for the remaining ~340.
