// Eight pressed specimens with a shared midrib and hand-drawn silhouettes.
const specimens=[
 ["#4c703a","M50 88C7 76 17 29 50 6C81 28 94 70 50 88Z"],
 ["#9c662b","M50 91C51 64 38 50 12 43Q8 31 19 24L24 26L26 19Q38 10 46 12L50 26L56 12Q70 13 77 19L79 26L85 25Q92 31 89 43Q53 52 50 91Z"],
 ["#a44c29","M50 80L25 85L28 75L6 53L19 51L16 31L36 44L33 15L43 21L50 3L57 21L67 15L64 44L84 31L81 51L94 53L72 75L75 85Z"],
 ["#47674e","M50 87C-1 73 5 28 32 27Q44 27 50 40C81 1 115 54 50 87Z"],
 ["#6f772d","M50 86C39 86 21 76 29 68Q39 65 22 59Q12 47 30 46C40 42 15 32 28 23Q43 29 41 14Q50 0 59 14Q57 29 72 23C85 32 60 42 70 46Q88 47 78 59Q61 65 71 68C79 76 61 86 50 86Z"],
 ["#597737","M50 90Q30 70 34 42L39 45Q40 19 50 4Q60 19 61 45L66 42Q70 70 50 90Z"],
 ["#b27031","M50 87L27 79L31 75L15 61L22 60L12 39L21 42L19 24L27 28L50 7L73 28L81 24L79 42L88 39L78 60L85 61L69 75L73 79Z"],
 ["#456656","M50 85Q34 72 17 70Q12 44 26 50Q46 57 30 40Q13 17 39 26Q45 31 42 17Q50 0 58 17Q55 31 61 26Q87 17 70 40Q54 57 74 50Q88 44 83 70Q66 72 50 85Z"]
];
export function specimen(i){
 const [ink,path]=specimens[i];
 return `<svg aria-hidden="true" viewBox="0 0 100 100" style="color:${ink};transform:rotate(${i%2?12:-12}deg)"><defs><clipPath id="blade${i}"><path d="${path}"/></clipPath></defs>
  <path d="M48 99Q53 75 50 51" stroke="currentColor" stroke-width="2" fill="none"/><path d="${path}" fill="currentColor"/>
  <g clip-path="url(#blade${i})" stroke="#f6dfaa" stroke-width="1" fill="none"><path d="M50 93V8"/>
  ${[1,-1].map(sign=>Array.from({length:8},(_,j)=>i===1?`<path d="M50 80Q50 46 ${50+sign*j*7} 9"/>`:`<path d="M50 ${81-j*9}q${sign*17} -18 ${sign*37} -28"/>`).join("")).join("")}</g></svg>`;
}
