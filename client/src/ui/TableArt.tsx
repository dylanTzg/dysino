/** Illustration vectorielle du salon. */
export default function TableArt() {
  return (
    <svg viewBox="0 0 600 530" aria-hidden="true" className="table-art">
      <defs>
        <linearGradient id="ivory" x2=".8" y2="1">
          <stop stopColor="#fffff8"/><stop offset=".62" stopColor="#f8efd9"/><stop offset="1" stopColor="#d1bb94"/>
        </linearGradient>
        <linearGradient id="brass" x2=".6" y2="1">
          <stop stopColor="#ae7033"/><stop offset=".4" stopColor="#ffdf91"/><stop offset="1" stopColor="#b37833"/>
        </linearGradient>
        <path id="spade" d="M0 -50C-12 -30 -48 -13 -48 12C-48 38 -17 44 -5 22Q-6 39 -19 48H19Q6 39 5 22C17 44 48 38 48 12C48 -13 12 -30 0 -50Z"/>
        <path id="heart" d="M0 46C-7 32 -47 7 -47 -17C-47 -47 -12 -51 0 -28C12 -51 47 -47 47 -17C47 7 7 32 0 46Z"/>
        <path id="shine" d="M0 -16Q1 -1 11 0Q1 1 0 16Q-1 1 -11 0Q-1 -1 0 -16" fill="#ffe2a0"/>
        <g id="paper">
          <rect y="4" width="216" height="312" rx="15" fill="#a78b5d"/>
          <rect width="216" height="312" rx="15" fill="url(#ivory)" stroke="#fff9de" strokeWidth="2"/>
          <rect x="7" y="7" width="202" height="298" rx="10" stroke="#bea06a" fill="none"/>
        </g>
        <g id="king" stroke="#192529" strokeWidth="2.6" strokeLinejoin="round">
          <path fill="#183538" d="M42 156V97L80 78H128L174 94V156"/>
          <path fill="#bf3231" d="M42 104L81 82L155 156H102Z"/>
          <path fill="url(#brass)" d="M42 97L52 92L123 156H105ZM174 96L162 90L123 132L132 141Z"/>
          <path fill="#efcb86" d="M76 53Q59 81 67 95L85 88L112 108L145 87L130 49Z"/>
          <path fill="#ffe5ba" d="M98 54L96 72L89 82L97 84V91L117 101L131 72V53Z"/>
          <path d="M100 67L111 69M101 72H106M117 65L113 81" fill="none"/>
          <path d="M95 88Q103 78 115 87L124 74L130 82Q130 109 108 118L99 94L112 96L108 89Z" fill="#1c3435"/>
          <path fill="url(#brass)" d="M79 61L67 27L91 43L105 22L120 43L146 27L135 61Z"/>
          <path d="M78 53H137M75 66L89 65L77 86M142 129L168 150" fill="none"/>
          <path fill="#be282e" d="M105 34L112 44L105 52L98 44Z"/>
          <use href="#heart" transform="translate(68 135) scale(.31)" fill="#f3c76e"/>
        </g>
        <g id="chip">
          <circle r="57" cy="10" fill="currentColor" stroke="#130f0a" strokeWidth="2"/>
          <circle r="56" cy="10" fill="none" stroke="#ad915c" strokeWidth="4" strokeDasharray="14 30"/>
          <circle r="57" fill="currentColor" stroke="#e0b766" strokeWidth="2"/>
          <circle r="50" stroke="#fff2cb" strokeWidth="13" strokeDasharray="13 26.27" fill="none"/>
          <circle r="41" stroke="#eac77e" strokeWidth="2" fill="none"/>
          <circle r="35" stroke="#eac77e" strokeDasharray="3 4" fill="none"/>
          <use href="#spade" transform="scale(.5)" fill="url(#brass)"/>
        </g>
      </defs>
      <g fill="none" stroke="#deb877">
        <circle cx="300" cy="260" r="238" opacity=".25"/>
        <circle cx="300" cy="260" r="229" opacity=".45" strokeDasharray="1 9" strokeWidth="6"/>
        <circle cx="300" cy="260" r="210" opacity=".22"/>
        {Array.from({length: 48}, (_, i) =>
          <path key={i} d="M300 54V100" transform={`rotate(${i*7.5} 300 260)`} opacity=".17"/>)}
      </g>
      <g style={{filter:"drop-shadow(3px 14px 12px #001512ac)"}} fontFamily="Georgia, serif" fontSize="36" fontWeight="bold" textAnchor="middle">
        <g transform="translate(111 96) rotate(-17 108 156)" fill="#bc2831">
          <use href="#paper"/>
          <rect x="42" y="21" width="132" height="270" fill="none" stroke="#172c2c" strokeWidth="3"/>
          {[0,180].map(angle => <g key={angle} transform={`rotate(${angle} 108 156)`}>
            <text x="25" y="43">K</text><use href="#heart" transform="translate(25 61) scale(.24)"/>
            <use href="#king"/>
          </g>)}
        </g>
        <g transform="translate(263 106) rotate(14 108 156)" fill="#122629">
          <use href="#paper"/>
          {[0,180].map(angle => <g key={angle} transform={`rotate(${angle} 108 156)`}>
            <text x="25" y="43">A</text><use href="#spade" transform="translate(25 61) scale(.24)"/>
            <path d="M48 18H183L198 33V248M176 18L198 40" fill="none" stroke="#bb9655"/>
            <use href="#shine" transform="translate(108 59) scale(.7)" style={{filter:"brightness(.76)"}}/>
          </g>)}
          <use href="#spade" transform="translate(108 156) scale(1.33)"/>
          <use href="#spade" transform="translate(108 156) scale(1.13)" fill="none" stroke="#dbb677"/>
          <use href="#spade" transform="translate(108 156) scale(.52)" fill="url(#brass)"/>
        </g>
        <g transform="translate(157 398) scale(1 .64)" color="#103b36">
          {[70,56,42,28,14,0].map(y => <use key={y} href="#chip" y={y}/>)}
        </g>
        <use href="#chip" transform="translate(245 430) rotate(-25) scale(.93 .85)" color="#a52630"/>
        <use href="#chip" transform="translate(441 424) rotate(10) scale(.95 .6)" color="#19232d"/>
      </g>
      <use href="#shine" x="300" y="22"/><use href="#shine" x="62" y="260"/>
      <use href="#shine" x="498" y="96"/><use href="#shine" x="531" y="320"/>
    </svg>
  );
}
