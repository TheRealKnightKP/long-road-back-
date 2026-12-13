/* Long Road Back - guide text (how to do each exercise, stretches, rules). */
(function (root) {
  'use strict';

  const HOW = {
    run: {
      title: '1 km run (solid effort)',
      cue: 'Steady first 600 m, then push the last 400 m.',
      steps: [
        'Do it in the morning, before the heat. Shade or early light is best for you.',
        'Walk 1 to 2 minutes first. Drink a little water.',
        'Run the first 600 m steady, breathing in through nose and mouth.',
        'Last 400 m: pick up the pace. This is the "solid effort" part.',
        'Walk 2 minutes to cool down, then rinse with cool water.'
      ],
      tips: ['Too hard to run it all? Run/walk it. Log it as done only when you covered 1 km.',
             'Stop and cool down if hives start spreading or you feel faint.']
    },
    push: {
      title: 'Pushups',
      cue: 'Body one straight line. Chest to a fist above the floor.',
      steps: [
        'Hands under shoulders, a bit wider. Feet together or hip-width.',
        'Squeeze glutes and abs so the body is a plank from head to heels.',
        'Lower with elbows about 45 degrees from your ribs, until chest is a fist from the floor.',
        'Press up fully, exhaling. Neck stays neutral.'
      ],
      tips: ['Form breaks? Drop to your knees. Those reps count.',
             'Do small sets (about 5), rest 45 s, repeat. Sets of 5 add up to 33 quickly.',
             'Harder later: lower for 3 seconds.']
    },
    squat: {
      title: 'Squats',
      cue: 'Hips back and down. Heels stay on the floor.',
      steps: [
        'Feet shoulder-width, toes slightly out.',
        'Sit hips back and down like onto a chair. Chest stays up.',
        'Go until thighs are about parallel (or as deep as you can with heels down).',
        'Knees track over your toes. Stand up squeezing the glutes.'
      ],
      tips: ['Sets of about 15 with 45 s rest works well.',
             'Harder later: pause 1 second at the bottom.']
    },
    back: {
      title: 'Floor lat rows (W pulldowns)',
      cue: 'Pull elbows down into a W. Squeeze the back for 1 second.',
      steps: [
        'Lie face down, legs straight, arms reaching overhead in a Y. Forehead just off the floor.',
        'Lift chest and arms a few centimetres (Superman position).',
        'Pull your elbows down and back toward your ribs and hips, making a W. Squeeze shoulder blades and lats.',
        'Hold 1 second. Reach forward slowly again. That is 1 rep.'
      ],
      tips: ['Free resistance: hold a towel taut between your hands and try to pull it apart as you row.',
             'Do not crank your lower back. Look at the floor, neck long.',
             'Easier: keep chest on the floor and only lift the arms.']
    },
    crunch: {
      title: 'Crunches',
      cue: 'Curl up with the abs, not the neck.',
      steps: [
        'On your back, knees bent, feet flat. Hands across the chest or lightly at the ears.',
        'Exhale and curl your shoulder blades off the floor. Eyes toward the knees.',
        'Pause 1 second at the top. Lower slowly.'
      ],
      tips: ['Never pull on your head. Small, controlled range is fine.']
    },
    legr: {
      title: 'Leg raises',
      cue: 'Lower back stays glued to the floor.',
      steps: [
        'On your back, hands under your hips, legs straight.',
        'Raise legs to vertical while exhaling.',
        'Lower slowly until about 5 cm above the floor. Do not let the back arch.'
      ],
      tips: ['Too hard? Bend your knees slightly. Stay controlled, never swing.']
    },
    plank: {
      title: 'Plank',
      cue: 'Straight line. Squeeze glutes and abs. Keep breathing.',
      steps: [
        'Forearms under shoulders, elbows under shoulders, legs straight.',
        'Squeeze glutes and abs. Do not let hips sag or pike up.',
        'Breathe slowly and hold until the timer ends.'
      ],
      tips: ['Hold time grows 5 s per week (30 s up to 60 s). If form breaks, stop the set and restart.']
    }
  };

  // Cool-down routine, about 7 minutes. secs = per side when sides is 2.
  const STRETCH = [
    { name: 'Cat-cow',               secs: 30, sides: 1, how: 'On hands and knees. Arch the back up, then dip it down. Slow, 10 rounds.' },
    { name: "Child's pose",          secs: 40, sides: 1, how: 'Sit back on your heels, arms reaching forward, forehead down. Breathe into the back.' },
    { name: 'Quad stretch',          secs: 30, sides: 2, how: 'Standing, pull one heel to your glute, knees together, hips tucked. Hold a wall if needed.' },
    { name: 'Hamstring stretch',     secs: 30, sides: 2, how: 'Sit with one leg straight, other foot to the inner thigh. Hinge forward with a flat back.' },
    { name: 'Hip flexor lunge',      secs: 30, sides: 2, how: 'Half-kneeling lunge. Squeeze the back glute and push hips forward gently.' },
    { name: 'Butterfly',             secs: 40, sides: 1, how: 'Sit with soles of feet together. Lean forward with a long back. Knees relax down.' },
    { name: 'Figure-4 glute stretch', secs: 30, sides: 2, how: 'On your back, ankle over opposite knee, pull the thigh toward the chest.' },
    { name: 'Cross-body shoulder',   secs: 25, sides: 2, how: 'Pull one arm across the chest with the other arm. Shoulders down.' },
    { name: 'Wrist and ankle circles', secs: 30, sides: 1, how: '10 slow circles each direction, both wrists and both ankles. Hapkido needs these.' }
  ];

  const HEAT = [
    'Train in the coolest part of the day. Use a fan, drink water, keep a wet cloth nearby.',
    'Hives or itching start? Stop, cool down, rest. Use the flare-up button so the app remembers.',
    'Hives plus swelling of lips or throat, trouble breathing, dizziness or fainting: stop and call emergency services (911 in Mexico) at once.',
    'Talk to your allergist about exercising with your heat trigger. This app is not medical advice.'
  ];

  const RULES = [
    ['XP', 'Every rep is 1 XP, every plank second 1 XP, the run is 100, each checkpoint +30, a full day +50, stretching +40.'],
    ['Belts', 'Belts follow total XP: Yellow 3,000, Orange 8,000, Green 14,000, Blue 20,000, Brown 27,000, Red 33,000, Black 38,000. A perfect run reaches Black around day 47.'],
    ['Bosses', 'Each chapter has a boss. Your XP is damage. Boss HP is 750 per chapter day. Defeated bosses stay defeated.'],
    ['Missed checkpoints', 'A checkpoint you did not finish by midnight heals the boss by 150 and carries half its reps (max +20 per exercise) into tomorrow morning. It never compounds.'],
    ['Streak and shields', 'Finish all three checkpoints to extend the streak. Every 7-day streak earns a shield (max 2). A missed day spends a shield, or resets the streak if you have none.'],
    ['Story', 'Finishing a day unlocks that day\'s scene. A missed day\'s scene is sealed until you finish 3 days in a row after it. The final scene needs the last boss down.'],
    ['Late is fine', 'You can finish any checkpoint any time before midnight. Sets with rests in between are encouraged.']
  ];

  // Monthly phases (30-day blocks from Day 1). Only how the reps are done changes, never the counts.
  const loadKg = m => (m >= 4 ? 5 + 2 * (m - 4) : 0);
  const PHASES = [
    [1, 'Base', 'Control and form. Nothing added yet.'],
    [2, 'Explosive intro', 'First set of each checkpoint: the first 5 pushups and 5 squats are explosive (push up fast, small jump on squats). All other reps stay controlled.'],
    [3, 'Full explosive', 'Every pushup and squat rep is fast on the way up (hands leave the floor if you can, jump on squats). Lower under control.'],
    [4, 'Weighted', 'Explosive like month 3, plus a backpack of ' + loadKg(4) + ' kg on pushups and squats.'],
    [5, 'More weight', 'Same as month 4, with ' + 2 + ' kg more in the backpack each month (month 5: ' + loadKg(5) + ' kg, month 6: ' + loadKg(6) + ' kg).']
  ];
  const phaseInfo = m => { const p = PHASES[Math.min(m, 5) - 1]; return { m, name: p[1], text: m >= 5 ? 'Explosive reps with a backpack of ' + loadKg(m) + ' kg on pushups and squats.' : p[2] }; };
  const BAG = 'Backpack: books or water bottles, weigh it so you know the kg. ';
  const phaseCue = (id, m, j) => {
    if (id !== 'push' && id !== 'squat') return '';
    if (m === 2) return j === 1 ? 'Month 2: make the first 5 reps explosive. Then slow down.' : '';
    if (m < 3) return '';
    const kg = loadKg(m);
    return 'Month ' + m + ': fast up, slow down.' + (kg ? ' ' + BAG + 'Load: ' + kg + ' kg.' : '') + ' If a tendon or joint aches, do that rep controlled. It still counts.';
  };

  root.Guide = { HOW, STRETCH, HEAT, RULES, PHASES, phaseInfo, phaseCue, loadKg };
})(typeof self !== 'undefined' ? self : this);
