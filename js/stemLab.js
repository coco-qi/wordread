// Practical STEM Practice Engine: Dynamic randomized Math, Physics & Chemistry problems with step-by-step solutions + Formula Calculators

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5);
}

function uniqueChoices(correctStr, distractors) {
  const set = new Set([correctStr]);
  const list = [correctStr];
  for (const d of distractors) {
    if (!set.has(d) && list.length < 4) {
      set.add(d);
      list.push(d);
    }
  }
  while (list.length < 4) {
    list.push(`${randInt(1, 99)}`);
  }
  const shuffled = shuffle(list);
  return { options: shuffled, answerIndex: shuffled.indexOf(correctStr) };
}

// ==================== MATH GENERATORS ====================
function genQuadratic() {
  let r1 = randInt(-6, 7);
  let r2 = randInt(-6, 7);
  if (r1 === 0) r1 = 2;
  if (r2 === 0 || r2 === r1) r2 = r1 + randInt(1, 4);
  const b = -(r1 + r2);
  const c = r1 * r2;
  const bStr = b === 0 ? '' : b > 0 ? ` + ${b}x` : ` - ${Math.abs(b)}x`;
  const cStr = c > 0 ? ` + ${c}` : ` - ${Math.abs(c)}`;
  const eq = `x²${bStr}${cStr} = 0`;
  const ans = `x₁ = ${Math.min(r1, r2)}, x₂ = ${Math.max(r1, r2)}`;
  const { options, answerIndex } = uniqueChoices(ans, [
    `x₁ = ${-Math.max(r1, r2)}, x₂ = ${-Math.min(r1, r2)}`,
    `x₁ = ${Math.min(r1, r2) + 1}, x₂ = ${Math.max(r1, r2) - 1}`,
    `x₁ = ${Math.min(r1, r2)}, x₂ = ${Math.max(r1, r2) + 2}`,
  ]);
  const delta = b * b - 4 * c;
  return {
    subject: 'math',
    topic: '一元二次方程求解',
    question: `解一元二次方程：${eq}`,
    options,
    answerIndex,
    steps: [
      `① 识别系数：a = 1，b = ${b}，c = ${c}`,
      `② 计算判别式：Δ = b² - 4ac = (${b})² - 4×1×(${c}) = ${delta} > 0`,
      `③ 因式分解：(x ${r1 > 0 ? '-' : '+'} ${Math.abs(r1)})(x ${r2 > 0 ? '-' : '+'} ${Math.abs(r2)}) = 0`,
      `④ 得两根：${ans}`,
    ],
  };
}

function genPythagoras() {
  const triples = [
    [3, 4, 5],
    [5, 12, 13],
    [6, 8, 10],
    [8, 15, 17],
    [9, 12, 15],
    [7, 24, 25],
  ];
  const [a, b, c] = pick(triples);
  const askHyp = Math.random() > 0.45;
  if (askHyp) {
    const ans = `${c}`;
    const { options, answerIndex } = uniqueChoices(ans, [`${c + 1}`, `${c - 1}`, `${a + b}`]);
    return {
      subject: 'math',
      topic: '勾股定理求斜边',
      question: `在 Rt△ABC 中，∠C = 90°，两直角边 a = ${a}，b = ${b}，求斜边 c 的长。`,
      options,
      answerIndex,
      steps: [
        `① 由勾股定理：c² = a² + b²`,
        `② 代入数值：c² = ${a}² + ${b}² = ${a * a} + ${b * b} = ${c * c}`,
        `③ 开方取正：c = √${c * c} = ${c}`,
      ],
    };
  } else {
    const ans = `${b}`;
    const { options, answerIndex } = uniqueChoices(ans, [`${b + 2}`, `${c - a}`, `${b - 1}`]);
    return {
      subject: 'math',
      topic: '勾股定理求直角边',
      question: `在 Rt△ABC 中，∠C = 90°，斜边 c = ${c}，直角边 a = ${a}，求另一直角边 b。`,
      options,
      answerIndex,
      steps: [
        `① 由勾股定理变形：b² = c² - a²`,
        `② 代入数值：b² = ${c}² - ${a}² = ${c * c} - ${a * a} = ${b * b}`,
        `③ 开方取正：b = √${b * b} = ${b}`,
      ],
    };
  }
}

function genLinearFunc() {
  const k = pick([-3, -2, -1, 1, 2, 3, 4]);
  const b = randInt(-5, 6);
  const x = randInt(-3, 5);
  const y = k * x + b;
  const bStr = b === 0 ? '' : b > 0 ? ` + ${b}` : ` - ${Math.abs(b)}`;
  const ans = `${y}`;
  const { options, answerIndex } = uniqueChoices(ans, [`${y + k}`, `${y - b || y + 2}`, `${-y || y + 3}`]);
  return {
    subject: 'math',
    topic: '一次函数求值',
    question: `已知一次函数 y = ${k}x${bStr}，当 x = ${x} 时，函数值 y 等于多少？`,
    options,
    answerIndex,
    steps: [
      `① 将 x = ${x} 代入解析式 y = ${k}x${bStr}`,
      `② 计算：y = (${k}) × (${x}) ${b >= 0 ? '+' : '-'} ${Math.abs(b)} = ${k * x} ${b >= 0 ? '+' : '-'} ${Math.abs(b)} = ${y}`,
    ],
  };
}

function genCylinderVolume() {
  const r = randInt(2, 6);
  const h = randInt(3, 10);
  const v = r * r * h;
  const ans = `${v}π`;
  const { options, answerIndex } = uniqueChoices(ans, [`${2 * r * h}π`, `${r * h}π`, `${v * 2}π`]);
  return {
    subject: 'math',
    topic: '几何立体体积计算',
    question: `一个圆柱体底面半径 r = ${r} cm，高 h = ${h} cm，求它的体积（结果保留 π）。`,
    options,
    answerIndex,
    steps: [
      `① 圆柱体积公式：V = π · r² · h`,
      `② 代入数值：V = π × ${r}² × ${h} = π × ${r * r} × ${h} = ${v}π cm³`,
    ],
  };
}

// ==================== PHYSICS GENERATORS ====================
function genOhmPower() {
  const R = pick([4, 5, 6, 8, 10, 12, 20]);
  const I = pick([0.5, 1, 1.5, 2, 3]);
  const U = Number((I * R).toFixed(1));
  const P = Number((U * I).toFixed(1));
  const askPower = Math.random() > 0.45;
  if (askPower) {
    const ans = `${P} W`;
    const { options, answerIndex } = uniqueChoices(ans, [
      `${Number((P * 2).toFixed(1))} W`,
      `${Number((U / R).toFixed(1))} W`,
      `${Number((U + I).toFixed(1))} W`,
    ]);
    return {
      subject: 'physics',
      topic: '电学 · 欧姆定律与电功率',
      question: `一个阻值 R = ${R} Ω 的定值电阻两端加上 U = ${U} V 的电压，求该电阻消耗的电功率 P。`,
      options,
      answerIndex,
      steps: [
        `① 由欧姆定律求电流：I = U / R = ${U} V / ${R} Ω = ${I} A`,
        `② 由电功率公式：P = U · I = ${U} V × ${I} A = ${P} W`,
        `③（或直接用 P = U² / R = ${U}² / ${R} = ${P} W）`,
      ],
    };
  } else {
    const ans = `${I} A`;
    const { options, answerIndex } = uniqueChoices(ans, [
      `${Number((I * 2).toFixed(1))} A`,
      `${Number((R / U).toFixed(2))} A`,
      `${Number((I + 1).toFixed(1))} A`,
    ]);
    return {
      subject: 'physics',
      topic: '电学 · 欧姆定律',
      question: `某导体电阻为 R = ${R} Ω，两端电压 U = ${U} V，通过该导体的电流 I 是多少？`,
      options,
      answerIndex,
      steps: [
        `① 欧姆定律公式：I = U / R`,
        `② 代入计算：I = ${U} V / ${R} Ω = ${I} A`,
      ],
    };
  }
}

function genLiquidPressure() {
  const h = pick([0.2, 0.5, 0.8, 1.2, 1.5, 2.0, 3.0]);
  const p = Math.round(1000 * 10 * h);
  const ans = `${p} Pa`;
  const { options, answerIndex } = uniqueChoices(ans, [
    `${p / 10} Pa`,
    `${p * 10} Pa`,
    `${Math.round(p / 2)} Pa`,
  ]);
  return {
    subject: 'physics',
    topic: '力学 · 液体压强计算',
    question: `在水下深度 h = ${h} m 处，水产生的压强 p 是多少？（ρ_水 = 1.0×10³ kg/m³，g 取 10 N/kg）`,
    options,
    answerIndex,
    steps: [
      `① 液体压强公式：p = ρ · g · h`,
      `② 代入数值：p = 1000 kg/m³ × 10 N/kg × ${h} m = ${p} Pa`,
    ],
  };
}

function genSpeedConvert() {
  const ms = pick([5, 10, 15, 20, 25, 30]);
  const kmh = ms * 3.6;
  const ans = `${kmh} km/h`;
  const { options, answerIndex } = uniqueChoices(ans, [
    `${ms * 3} km/h`,
    `${ms * 6} km/h`,
    `${Number((ms / 3.6).toFixed(1))} km/h`,
  ]);
  return {
    subject: 'physics',
    topic: '运动学 · 速度单位换算',
    question: `一辆汽车以 ${ms} m/s 的速度匀速行驶，换算成 km/h 是多少？`,
    options,
    answerIndex,
    steps: [
      `① 速度换算关系：1 m/s = 3.6 km/h`,
      `② 计算：${ms} × 3.6 = ${kmh} km/h`,
    ],
  };
}

function genWorkPower() {
  const F = pick([20, 40, 50, 80, 100, 150]);
  const s = pick([4, 5, 6, 8, 10]);
  const t = pick([2, 4, 5, 10]);
  const W = F * s;
  const P = W / t;
  const ans = `${P} W`;
  const { options, answerIndex } = uniqueChoices(ans, [
    `${W} W`,
    `${P * 2} W`,
    `${F * t} W`,
  ]);
  return {
    subject: 'physics',
    topic: '力学 · 功与功率',
    question: `用 F = ${F} N 的水平推力使物体沿推力方向移动 s = ${s} m，用时 t = ${t} s，求推力的功率 P。`,
    options,
    answerIndex,
    steps: [
      `① 先算推力做的功：W = F · s = ${F} N × ${s} m = ${W} J`,
      `② 再算功率：P = W / t = ${W} J / ${t} s = ${P} W`,
    ],
  };
}

// ==================== CHEMISTRY GENERATORS ====================
const VALENCE_BANK = [
  { formula: 'KMnO₄', elem: 'Mn', ans: '+7', steps: ['① 已知 K 为 +1 价，O 为 -2 价', '② 设 Mn 为 x：(+1) + x + 4×(-2) = 0', '③ 解得 x = +7'] },
  { formula: 'K₂Cr₂O₇', elem: 'Cr', ans: '+6', steps: ['① 已知 K 为 +1 价，O 为 -2 价', '② 设 Cr 为 x：2×(+1) + 2x + 7×(-2) = 0', '③ 解得 2x = 12 → x = +6'] },
  { formula: 'H₂SO₄', elem: 'S', ans: '+6', steps: ['① 已知 H 为 +1 价，O 为 -2 价', '② 设 S 为 x：2×(+1) + x + 4×(-2) = 0', '③ 解得 x = +6'] },
  { formula: 'HNO₃', elem: 'N', ans: '+5', steps: ['① 已知 H 为 +1 价，O 为 -2 价', '② 设 N 为 x：(+1) + x + 3×(-2) = 0', '③ 解得 x = +5'] },
  { formula: 'NaClO', elem: 'Cl', ans: '+1', steps: ['① 已知 Na 为 +1 价，O 为 -2 价', '② 设 Cl 为 x：(+1) + x + (-2) = 0', '③ 解得 x = +1'] },
  { formula: 'Fe₂O₃', elem: 'Fe', ans: '+3', steps: ['① 已知 O 为 -2 价', '② 设 Fe 为 x：2x + 3×(-2) = 0', '③ 解得 x = +3'] },
  { formula: 'NH₃', elem: 'N', ans: '-3', steps: ['① 已知 H 为 +1 价', '② 设 N 为 x：x + 3×(+1) = 0', '③ 解得 x = -3'] },
];

function genValence() {
  const item = pick(VALENCE_BANK);
  const pool = ['+1', '+2', '+3', '+4', '+5', '+6', '+7', '-2', '-3'].filter((v) => v !== item.ans);
  const { options, answerIndex } = uniqueChoices(item.ans, shuffle(pool).slice(0, 3));
  return {
    subject: 'chemistry',
    topic: '化学 · 化合价推算',
    question: `计算化合物 ${item.formula} 中 ${item.elem} 元素的化合价：`,
    options,
    answerIndex,
    steps: item.steps,
  };
}

const EQUATION_BANK = [
  {
    q: '配平铁丝在氧气中燃烧的方程式：__Fe + __O₂ —(点燃)→ __Fe₃O₄，化学计量数依次是？',
    ans: '3, 2, 1',
    wrong: ['2, 1, 1', '3, 4, 1', '1, 2, 1'],
    steps: ['① 生成物 Fe₃O₄ 中含 3 个 Fe 和 4 个 O', '② 左边配 3 个 Fe 和 2 个 O₂（共 4 个 O）', '③ 完整方程式：3Fe + 2O₂ —(点燃)→ Fe₃O₄'],
  },
  {
    q: '配平高炉炼铁方程式：__CO + __Fe₂O₃ —(高温)→ __Fe + __CO₂，计量数依次是？',
    ans: '3, 1, 2, 3',
    wrong: ['2, 1, 2, 2', '1, 1, 2, 1', '3, 2, 4, 3'],
    steps: ['① 1 个 Fe₂O₃ 含 3 个 O，需 3 个 CO 夺取生成 3 个 CO₂', '② 同时生成 2 个 Fe', '③ 完整方程式：3CO + Fe₂O₃ —(高温)→ 2Fe + 3CO₂'],
  },
  {
    q: '实验室用双氧水制氧气的方程式：2H₂O₂ —(MnO₂)→ 2H₂O + O₂↑，其中 MnO₂ 的作用是？',
    ans: '催化剂（加快反应速率，质量和化学性质不变）',
    wrong: ['反应物（提供氧原子）', '生成物', '干燥剂'],
    steps: ['① MnO₂ 写在等号上方，是该反应的催化剂', '② 特点：“一变两不变”——改变反应速率，反应前后自身质量和化学性质不变'],
  },
  {
    q: '下列哪种现象能证明稀盐酸与氢氧化钠发生了中和反应？',
    ans: '向滴有酚酞的 NaOH 溶液中逐滴加稀盐酸，溶液由红色变为无色',
    wrong: ['产生大量气泡', '生成蓝色沉淀', '溶液变为深蓝色'],
    steps: ['① NaOH 溶液呈碱性，遇酚酞变红', '② 滴加 HCl 发生反应 NaOH + HCl == NaCl + H₂O，碱性消失，红色褪去'],
  },
];

function genChemEquation() {
  const item = pick(EQUATION_BANK);
  const { options, answerIndex } = uniqueChoices(item.ans, item.wrong);
  return {
    subject: 'chemistry',
    topic: '化学 · 方程式与实验',
    question: item.q,
    options,
    answerIndex,
    steps: item.steps,
  };
}

function genSolutionPercent() {
  const solute = pick([10, 15, 20, 25, 30, 40]);
  const water = pick([40, 60, 75, 80, 100, 160]);
  const total = solute + water;
  const pct = Number(((solute / total) * 100).toFixed(1));
  const ans = `${pct}%`;
  const { options, answerIndex } = uniqueChoices(ans, [
    `${Number(((solute / water) * 100).toFixed(1))}%`,
    `${Number((pct / 2).toFixed(1))}%`,
    `${Number(Math.min(95, pct + 10).toFixed(1))}%`,
  ]);
  return {
    subject: 'chemistry',
    topic: '化学 · 溶质质量分数计算',
    question: `将 ${solute} g 食盐完全溶解在 ${water} g 水中，所得食盐水的溶质质量分数约是多少？`,
    options,
    answerIndex,
    steps: [
      `① 溶液总质量 = 溶质质量 + 溶剂质量 = ${solute} g + ${water} g = ${total} g`,
      `② 溶质质量分数 = (溶质质量 / 溶液质量) × 100% = (${solute} / ${total}) × 100% ≈ ${pct}%`,
    ],
  };
}

export function generateStemProblem(subject = 'all') {
  const pools = {
    math: [genQuadratic, genPythagoras, genLinearFunc, genCylinderVolume],
    physics: [genOhmPower, genLiquidPressure, genSpeedConvert, genWorkPower],
    chemistry: [genValence, genChemEquation, genSolutionPercent],
  };
  if (subject !== 'all' && pools[subject]) {
    return pick(pools[subject])();
  }
  const all = [...pools.math, ...pools.physics, ...pools.chemistry];
  return pick(all)();
}

// ==================== PRACTICAL HOMEWORK CALCULATORS ====================
export function solveQuadraticCalc(a, b, c) {
  if (!a || Number.isNaN(a)) return '二次项系数 a 不能为 0。';
  const delta = b * b - 4 * a * c;
  const lines = [`方程：${a}x² + (${b})x + (${c}) = 0`, `判别式 Δ = b² - 4ac = ${delta.toFixed(4).replace(/\.?0+$/, '')}`];
  if (delta > 0) {
    const x1 = (-b + Math.sqrt(delta)) / (2 * a);
    const x2 = (-b - Math.sqrt(delta)) / (2 * a);
    lines.push(`Δ > 0，有两个不等实根：`);
    lines.push(`x₁ = ${x1.toFixed(4).replace(/\.?0+$/, '')}，x₂ = ${x2.toFixed(4).replace(/\.?0+$/, '')}`);
  } else if (delta === 0) {
    const x = -b / (2 * a);
    lines.push(`Δ = 0，有两个相等实根：x₁ = x₂ = ${x.toFixed(4).replace(/\.?0+$/, '')}`);
  } else {
    lines.push(`Δ < 0，在实数范围内无实数根。`);
  }
  return lines.join('\n');
}

export function solveOhmCalc(u, i, r) {
  const hasU = u !== '' && !Number.isNaN(Number(u));
  const hasI = i !== '' && !Number.isNaN(Number(i));
  const hasR = r !== '' && !Number.isNaN(Number(r));
  const count = [hasU, hasI, hasR].filter(Boolean).length;
  if (count < 2) return '请任意填入电压 U、电流 I、电阻 R 中的两项！';
  let U = hasU ? Number(u) : null;
  let I = hasI ? Number(i) : null;
  let R = hasR ? Number(r) : null;
  if (U === null) U = I * R;
  else if (I === null) {
    if (R === 0) return '电阻 R 不能为 0。';
    I = U / R;
  } else if (R === null) {
    if (I === 0) return '电流 I 不能为 0。';
    R = U / I;
  }
  const P = U * I;
  const fmt = (n) => Number(n.toFixed(4));
  return [
    `电压 U = ${fmt(U)} V`,
    `电流 I = ${fmt(I)} A`,
    `电阻 R = ${fmt(R)} Ω`,
    `电功率 P = U × I = ${fmt(P)} W`,
  ].join('\n');
}
