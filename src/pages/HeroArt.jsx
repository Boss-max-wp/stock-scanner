// 主卡片插圖，每種風格一張，全部是自己畫的向量圖。
const Lamp = () => <svg className="art" viewBox="0 0 170 180" aria-hidden="true">
  <defs><radialGradient id="glow"><stop offset="0" stopColor="#ffdfa8" stopOpacity=".75" /><stop offset="1" stopColor="#ffdfa8" stopOpacity="0" /></radialGradient></defs>
  <ellipse cx="78" cy="112" rx="78" ry="62" fill="url(#glow)" />
  <path d="M142 166V96L112 58" fill="none" stroke="#15120f" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  <path d="M120 44c-16-8-36 4-46 30l42 20c8-20 14-40 4-50z" fill="#15120f" /><path d="M74 74l42 20" stroke="#ffe7bd" strokeWidth="5" strokeLinecap="round" />
  <rect x="122" y="162" width="40" height="7" rx="3.5" fill="#15120f" />
  <rect x="64" y="140" width="22" height="28" rx="3" fill="#3b2f25" /><path d="M75 124c6 7 5 13 0 14-5-1-6-7 0-14z" fill="#ffc36b" />
  <path d="M0 169h170" stroke="#15120f" strokeWidth="3" />
</svg>

const TOWERS = [[4, 16], [26, 9], [48, 20], [80, 12], [118, 26], [140, 17], [176, 11], [206, 31], [228, 22], [252, 14], [282, 37], [304, 25], [330, 18], [362, 29], [386, 13]]
const City = () => <svg className="art" viewBox="0 0 400 180" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  {TOWERS.map(([x, h], i) => <g key={x}><rect x={x} y={142 - h} width="17" height={h} fill="#181b2e" />
    {[0, 1, 2].filter((k) => k * 9 + 6 < h).map((k) => <rect key={k} x={x + 4 + ((i + k) % 2) * 6} y={147 - h + k * 9} width="2.5" height="3" fill="#ffcf8a" />)}</g>)}
  {TOWERS.map(([x, h], i) => <rect key={x} x={x + 6} y={147} width="2" height={8 + (h % 14)} rx="1" fill={i % 3 ? '#ffb066' : '#ff7a4a'} opacity=".55" />)}
</svg>

const Face = ({ x, y, happy }) => <><circle cx={x - 8} cy={y} r="2.6" fill="#1c1b1f" /><circle cx={x + 8} cy={y} r="2.6" fill="#1c1b1f" />
  <path d={happy ? `M${x - 4} ${y + 5}q4 5 8 0` : `M${x - 3} ${y + 7}h6`} fill="none" stroke="#1c1b1f" strokeWidth="1.8" strokeLinecap="round" /></>
const soft = (id, a, b) => <radialGradient id={id} cx=".35" cy=".28" r=".85"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></radialGradient>
// 三個原創角色：硬幣、收據、零錢袋
const Buddies = () => <svg className="art" viewBox="0 0 210 130" aria-hidden="true">
  <defs>{soft('coin', '#ffe08a', '#f0ae2b')}{soft('slip', '#ffffff', '#cfe9df')}{soft('bag', '#ffb9a6', '#ea7660')}</defs>
  {[38, 104, 170].map((x) => <ellipse key={x} cx={x} cy="122" rx="28" ry="4.5" fill="#1c1b1f" opacity=".1" />)}
  <path d="M28 108v11M48 108v11" stroke="#d9951b" strokeWidth="7" strokeLinecap="round" /><circle cx="38" cy="82" r="31" fill="url(#coin)" /><circle cx="38" cy="82" r="24" fill="none" stroke="#fff2c4" strokeWidth="2.5" /><Face x={38} y={79} happy />
  <path d="M95 106v13M113 106v13" stroke="#93c4b3" strokeWidth="7" strokeLinecap="round" /><path d="M80 40q0-8 8-8h32q8 0 8 8v70l-8-6-8 6-8-6-8 6-8-6-8 6z" fill="url(#slip)" /><path d="M91 84h26M91 92h17" stroke="#93c4b3" strokeWidth="3" strokeLinecap="round" /><Face x={104} y={56} />
  <path d="M160 108v11M180 108v11" stroke="#c9553f" strokeWidth="7" strokeLinecap="round" /><path d="M158 60c-26 14-30 52-10 52h44c20 0 16-38-10-52z" fill="url(#bag)" /><path d="M156 47q14 9 28 0l-3 14h-22z" fill="#ee8772" /><path d="M156 61h28" stroke="#fff1d6" strokeWidth="4" strokeLinecap="round" /><Face x={170} y={84} happy />
</svg>

const Doodle = () => <svg className="art" viewBox="0 0 190 130" fill="none" stroke="#2b2a33" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M18 62c1 24 3 45 9 53 12 5 31 5 42-1 6-10 8-30 8-53-20 3-40 3-59 1z" fill="#fffdf6" /><path d="M77 72c18-5 22 24-5 26M19 70c18 4 38 4 57-1" /><path d="M35 50c-7-9 6-13 0-24M54 50c-7-9 6-13 0-24" />
  <path d="M47 82c-5-8-16-1-9 7l10 9 9-10c6-8-6-14-10-6z" fill="#d6503f" stroke="#d6503f" strokeWidth="1.5" />
  <ellipse cx="138" cy="112" rx="29" ry="9" fill="#f2c14b" /><path d="M109 103c0 12 58 12 58 0" /><ellipse cx="138" cy="101" rx="29" ry="9" fill="#f2c14b" /><ellipse cx="135" cy="90" rx="28" ry="9" fill="#ffd976" />
  <path d="M142 86c-7-4-16 0-9 4s4 8-7 4M135 82v16" strokeWidth="2" />
  <path d="M168 34l3 9 9 2-9 3-3 9-3-9-9-3 9-2zM112 40l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#fffdf6" strokeWidth="2" />
</svg>

export default ({ look }) => ({ ash: <Lamp />, dusk: <City />, cute: <Buddies />, sketch: <Doodle /> }[look] || null)
