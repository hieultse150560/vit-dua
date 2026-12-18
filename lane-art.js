(function (root) {
  'use strict';
  // Lane things (race rooms) drawn as the real thing, with the height you can see. Low things sit in the water: jump
  // over them. High things fly or hang at head height over their shadow on the water: dive under them. Brake things
  // keep coming down or across onto a red ring just ahead: brake and let them pass. Dash things chase you from behind,
  // over a dark swirl, closing in on your tail: dash away. The gold rune floats up high (jump for it), the pearl rune lies under
  // the water (dive for it). The engine only knows the key, so each obstacle takes one drawing of its key's pool,
  // picked from the race seed and its place: every page draws the same.
  const L = 'stroke-linejoin="round" stroke-linecap="round"';
  const FOAM = `<path d="M2 47Q8 43 14 47T26 47T38 47T50 47T62 47T78 47" fill="none" stroke="#f6ffff" stroke-width="3" ${L}/>`;
  const POOL_SHADOW = '<ellipse cx="40" cy="48" rx="36" ry="6" fill="#0f5a5a" opacity=".3"/>';
  // Dotted flight path (a falling coconut, a leaping fish): where it is going, in white like spray.
  const TRAIL = `fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray=".5 3.5" opacity=".8" ${L}`;
  const leaf = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 0C4 -6 13 -6 18 0C13 6 4 6 0 0Z" fill="url(#lt-leaf2)" stroke="#3f6b28" stroke-width=".9"/><path d="M2 0H15" stroke="#c6e89a" stroke-width=".8" opacity=".7"/></g>`;
  // A round net float half in the water, the rope through its middle.
  const ball = (x, fill, edge) => `<circle cx="${x}" cy="41" r="7" fill="${fill}" stroke="${edge}" stroke-width="1.2"/><path d="M${x - 7} 41.5Q${x} 44.5 ${x + 7} 41.5" fill="none" stroke="${edge}" stroke-width="1" opacity=".5"/><ellipse cx="${x - 2.4}" cy="37.6" rx="2.8" ry="1.7" fill="#fff" opacity=".6" transform="rotate(-25 ${x - 2.4} 37.6)"/>`;
  const bow = (x, y, c) => `<path d="M${x - 3} ${y - 2.4}L${x} ${y}L${x - 3} ${y + 2.4}ZM${x + 3} ${y - 2.4}L${x} ${y}L${x + 3} ${y + 2.4}Z" fill="${c}" stroke="#b4553f" stroke-width=".6" ${L}/>`;
  const dots = (y, xs, r) => xs.map(x => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
  const ART = {
    // Low: jump over.
    rock: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="40" cy="47" rx="38" ry="7" fill="#0f5a5a" opacity=".28"/><path d="M62 47C61 41 65 37 70 37C75 37 78 41 77 47Z" fill="url(#lt-rock)" stroke="#7a5c42" stroke-width="1.3" stroke-opacity=".7" ${L}/><path d="M8 47C6 34 12 20 25 14C33 9 46 8 56 13C67 18 74 30 73 47Z" fill="url(#lt-rock)" stroke="#7a5c42" stroke-width="1.4" stroke-opacity=".75" ${L}/><path d="M56 13C64 20 67 31 64 40C62 44 58 47 53 47H73C74 30 67 18 56 13Z" fill="#6e5038" opacity=".22"/><ellipse cx="35" cy="20" rx="11" ry="4.5" fill="#fff3dc" opacity=".5" transform="rotate(-12 35 20)"/><path d="M17 33C17 26 22 20 29 18" fill="none" stroke="#fff6e2" stroke-width="3.2" opacity=".65" ${L}/><path d="M4 47Q40 53 78 47" fill="none" stroke="#effffb" stroke-width="2.4" opacity=".9" ${L}/><path d="M1 51Q11 48 21 51T41 51T61 51T80 51" fill="none" stroke="#e8fffb" stroke-width="1.6" opacity=".55" ${L}/></svg>`,
    log: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="41" cy="48" rx="37" ry="6" fill="#0f5a5a" opacity=".28"/><path d="M13 31H66C72 31 76 35.5 76 41C76 46.5 72 51 66 51H13Z" fill="url(#lt-bark)" stroke="#5b3d24" stroke-width="1.4" stroke-opacity=".85" ${L}/><path d="M24 41.5C36 40.5 50 42 66 41M22 47C34 46 48 47.5 64 46.5" fill="none" stroke="#4a3019" stroke-width="1.2" opacity=".45" ${L}/><path d="M20 34C34 32.5 52 33 67 34" fill="none" stroke="#d9b07a" stroke-width="1.8" opacity=".6" ${L}/><ellipse cx="13" cy="41" rx="7" ry="10" fill="#e8c38c" stroke="#5b3d24" stroke-width="1.4"/><ellipse cx="13" cy="41" rx="4.4" ry="6.5" fill="none" stroke="#b98a52" stroke-width="1.1"/><ellipse cx="13" cy="41" rx="1.8" ry="2.8" fill="none" stroke="#b98a52" stroke-width="1"/><path d="M52 32C53 26 56 22 61 19" fill="none" stroke="#5b3d24" stroke-width="2.6" ${L}/><path d="M61 19C65 15 71 16 73 20C68 21.5 64 21 61 19Z" fill="#7cb342" stroke="#4f7a2a" stroke-width="1" ${L}/>${FOAM}</svg>`,
    hyacinth: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56">${POOL_SHADOW}<path d="M8 46C4 38 8 29 17 29C21 23 30 25 31 33C32 40 26 46 8 46Z" fill="url(#lt-leaf)" stroke="#3d6b2a" stroke-width="1.2" ${L}/><path d="M50 46C49 37 55 30 63 32C70 32 76 39 72 46Z" fill="url(#lt-leaf)" stroke="#3d6b2a" stroke-width="1.2" ${L}/><path d="M26 46C22 33 30 21 41 22C52 21 58 32 55 46Z" fill="url(#lt-leaf)" stroke="#3d6b2a" stroke-width="1.2" ${L}/><path d="M41 24V44M19 31C20 36 22 41 24 45M63 34C62 38 61 42 60 45" fill="none" stroke="#c8ec98" stroke-width="1.1" opacity=".7" ${L}/><ellipse cx="35" cy="28" rx="6" ry="2.5" fill="#efffd8" opacity=".45" transform="rotate(-20 35 28)"/><path d="M43 23C43 17 44 12 45 7" fill="none" stroke="#4f8a32" stroke-width="2" ${L}/><g stroke="#7a5cbf" stroke-width=".8"><circle cx="45" cy="5.5" r="5.2" fill="#c9b4f4"/><circle cx="38" cy="10" r="5" fill="#b59ce8"/><circle cx="52" cy="10.5" r="5" fill="#c3aef0"/><circle cx="41" cy="16" r="4.6" fill="#a98fe0"/><circle cx="49" cy="16.5" r="4.6" fill="#b9a2ec"/></g><g fill="#ffd54a" stroke="#6a4bb0" stroke-width=".5"><circle cx="45" cy="5" r="1.4"/><circle cx="38" cy="9.5" r="1.3"/><circle cx="52" cy="10" r="1.3"/><circle cx="41" cy="15.6" r="1.2"/><circle cx="49" cy="16" r="1.2"/></g>${FOAM}</svg>`,
    turtle: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="42" cy="48" rx="36" ry="6" fill="#0f5a5a" opacity=".3"/><path d="M64 45C70 42 76 43 78 47C74 48.5 69 48 64 47Z" fill="#8fb35a" stroke="#3f5a2a" stroke-width="1.1" ${L}/><path d="M18 41C12 37 5 38 3 42C4 46 10 48 18 46Z" fill="#9cc261" stroke="#3f5a2a" stroke-width="1.2" ${L}/><circle cx="7.5" cy="41" r="1.4" fill="#1b2226"/><circle cx="7.9" cy="40.6" r=".45" fill="#fff"/><path d="M4.5 44C6 45 8 45 9.5 44.3" fill="none" stroke="#3f5a2a" stroke-width=".9" ${L}/><path d="M16 47C16 31 27 21 43 21C59 21 70 31 70 47Z" fill="url(#lt-shell)" stroke="#3f5a2a" stroke-width="1.4" ${L}/><path d="M43 22V28M30 26L35 33M56 26L51 33M35 33H51L55 41H31ZM31 41L22 46M55 41L64 46M35 33L24 37M51 33L62 37" fill="none" stroke="#2f4a20" stroke-width="1.2" opacity=".55" ${L}/><ellipse cx="36" cy="27" rx="9" ry="3.5" fill="#f0f8c4" opacity=".4" transform="rotate(-15 36 27)"/><path d="M15 47C25 44 61 44 71 47" fill="none" stroke="#d8e08a" stroke-width="2.2" ${L}/>${FOAM}</svg>`,
    barrel: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="40" cy="48" rx="30" ry="6" fill="#0f5a5a" opacity=".3"/><path d="M23 14C20.5 26 20.5 38 23 49H57C59.5 38 59.5 26 57 14Z" fill="url(#lt-barrel)" stroke="#5b3d24" stroke-width="1.4" ${L}/><path d="M31 14.5C29.5 26 29.5 38 31 49M40 15V49M49 14.5C50.5 26 50.5 38 49 49" fill="none" stroke="#5b3d24" stroke-width="1" opacity=".5"/><path d="M26 20C25 28 25 34 26 42" fill="none" stroke="#f0cf9a" stroke-width="2.2" opacity=".55" ${L}/><path d="M21.8 22C33 24 47 24 58.2 22M21.3 40C33 42 47 42 58.7 40" fill="none" stroke="#5f6b75" stroke-width="3.2" ${L}/><path d="M23 21.3C33 23 47 23 57 21.3M22.5 39.3C33 41 47 41 57.5 39.3" fill="none" stroke="#b3bdc6" stroke-width="1" ${L}/><ellipse cx="40" cy="14" rx="17" ry="4.5" fill="#c99a64" stroke="#5b3d24" stroke-width="1.3"/><path d="M30 13.5H50" stroke="#8a6238" stroke-width="1" opacity=".6"/>${FOAM}</svg>`,
    // A string of fishing-net floats, the net hanging under the water, a little flag on the end float.
    float: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="40" cy="48" rx="38" ry="6" fill="#0f5a5a" opacity=".28"/><path d="M5 47L11 54L17 47L23 54L29 47L35 54L41 47L47 54L53 47L59 54L65 47L71 54M5 54L11 47L17 54L23 47L29 54L35 47L41 54L47 47L53 54L59 47L65 54L71 47" fill="none" stroke="#e8fffb" stroke-width=".8" opacity=".4" ${L}/><path d="M69 36L72 15" stroke="#8a6238" stroke-width="1.6" ${L}/><path d="M72 15L62.5 18.5L71.4 22.5Z" fill="#f28b7d" stroke="#b8483c" stroke-width=".9" ${L}/><path d="M1 43Q6.5 47.5 12 42Q21.5 48.5 31 42Q40.5 48.5 50 42Q59.5 48.5 69 42Q74 46.5 79 44" fill="none" stroke="#a88456" stroke-width="2.2" ${L}/><path d="M1 42.6Q6.5 47 12 41.6Q21.5 48 31 41.6Q40.5 48 50 41.6Q59.5 48 69 41.6Q74 46 79 43.6" fill="none" stroke="#efdcb2" stroke-width=".8" opacity=".8" ${L}/>${ball(12, 'url(#lt-float)', '#b4582a')}${ball(31, '#fff3da', '#c79a5a')}${ball(50, 'url(#lt-float)', '#b4582a')}${ball(69, '#fff3da', '#c79a5a')}${FOAM}</svg>`,
    // A honeycomb sandal adrift, side on and riding high (it is light): rows of holes over the toe, the heel strap
    // folded back, a deeper blue sole.
    sandal: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="41" cy="48" rx="34" ry="6" fill="#0f5a5a" opacity=".28"/><g transform="translate(0 -4) rotate(-5 40 40)"><path d="M10 43.5C10 40.5 12.5 38.5 16 38.5H64C68 38.5 71 40.5 71 43.5C71 46.5 68 48.5 64 48.5H16C12.5 48.5 10 46.5 10 43.5Z" fill="#5d9fcb" stroke="#346f96" stroke-width="1.3" ${L}/><path d="M13 40.6H68" stroke="#b9e1f4" stroke-width="1" opacity=".8" ${L}/><path d="M58 39C59 31 66 29 70.5 33C72 35 71.5 38 70 40" fill="none" stroke="#346f96" stroke-width="4.6" ${L}/><path d="M58 39C59 31 66 29 70.5 33C72 35 71.5 38 70 40" fill="none" stroke="#a9d8f0" stroke-width="2.8" ${L}/><path d="M12 40C12 31 19 25 31 24C42 23 51 26 56 32L59 39.5Z" fill="url(#lt-sandal)" stroke="#346f96" stroke-width="1.3" ${L}/><path d="M49 28Q54.5 29.5 57 33" fill="none" stroke="#346f96" stroke-width="2" ${L}/><g fill="#3f7fa6" opacity=".55">${dots(28.5, [26, 32, 38, 44], 1.7)}${dots(32.5, [19, 25, 31, 37, 43, 49], 1.7)}${dots(36.5, [16, 22, 28, 34, 40, 46, 52], 1.7)}</g><path d="M16 34C17 30 21 27 28 26" fill="none" stroke="#f4fbff" stroke-width="2.2" opacity=".75" ${L}/></g>${FOAM}</svg>`,
    // A woven bamboo basket afloat, tipped a little: dark inside, a lashed rim, the weave in two tones.
    basket: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="40" cy="48" rx="36" ry="6" fill="#0f5a5a" opacity=".3"/><g transform="rotate(-4 40 36)"><path d="M9 27C10 39 20 47.5 40 47.5C60 47.5 70 39 71 27Z" fill="url(#lt-basket)" stroke="#8a5f2c" stroke-width="1.3" ${L}/><path d="M17 29.5Q20 40 26 45M24 30.5Q26.5 41 31 46.5M32 31Q33.5 41.5 36 47.2M40 31.2V47.5M48 31Q46.5 41.5 44 47.2M56 30.5Q53.5 41 49 46.5M63 29.5Q60 40 54 45" fill="none" stroke="#8a5f2c" stroke-width="1.1" opacity=".5" ${L}/><path d="M11.5 33Q40 41.5 68.5 33M19 43Q40 49 61 43" fill="none" stroke="#fbe6b4" stroke-width="2.2" stroke-dasharray="3.4 3.4" opacity=".8"/><path d="M14.5 38Q40 46 65.5 38" fill="none" stroke="#fbe6b4" stroke-width="2.2" stroke-dasharray="3.4 3.4" stroke-dashoffset="3.4" opacity=".8"/><ellipse cx="40" cy="27" rx="30.5" ry="6.5" fill="#8f6431"/><path d="M17 26Q40 30.5 63 26M23 23.5Q40 26.5 57 23.5" fill="none" stroke="#c49656" stroke-width="1.4" stroke-dasharray="3 3" opacity=".6"/><ellipse cx="40" cy="27" rx="31" ry="7" fill="none" stroke="#c99a55" stroke-width="3"/><ellipse cx="40" cy="26.4" rx="31" ry="7" fill="none" stroke="#f7e2ac" stroke-width="1" opacity=".8"/><path d="M18 32.5l2-2.6M28 33.6l2-2.6M38 34.1l2-2.6M48 33.8l2-2.6M58 32.6l2-2.6" stroke="#8a5f2c" stroke-width="1" ${L}/></g>${FOAM}</svg>`,
    // High: dive under.
    gull: `<svg class="thing-art" viewBox="0 0 80 54" width="72" height="48"><path class="wing" d="M38 30C42 18 52 8 66 4C64 12 58 22 47 33Z" fill="url(#lt-wing-far)" stroke="#55656e" stroke-width="1.3" ${L}/><path d="M52 33L68 28L66 40Z" fill="#e6ecef" stroke="#55656e" stroke-width="1.3" ${L}/><path d="M18 32C22 26 34 25 46 28C54 30 58 34 54 38C46 43 30 43 22 40C19 38 17 35 18 32Z" fill="url(#lt-bird)" stroke="#55656e" stroke-width="1.3" ${L}/><path d="M24 39C32 42 45 41 52 37" fill="none" stroke="#b9c5cc" stroke-width="2" opacity=".7" ${L}/><path d="M38 41l-3 4M43 41l-2 4" stroke="#ef8a2b" stroke-width="2" ${L}/><circle cx="20" cy="29" r="7.5" fill="url(#lt-bird)" stroke="#55656e" stroke-width="1.3"/><path d="M13 28L3 31.5L13 33Z" fill="#f6a623" stroke="#b06c12" stroke-width="1" ${L}/><circle cx="17.5" cy="27.5" r="1.8" fill="#1b2226"/><circle cx="18.1" cy="26.9" r=".6" fill="#fff"/><g class="wing"><path d="M30 32C32 18 40 8 54 2C54 10 50 22 44 34Z" fill="url(#lt-wing)" stroke="#55656e" stroke-width="1.3" ${L}/><path d="M48.5 5L54 2L53.4 8.5" fill="none" stroke="#2c353a" stroke-width="3.6" ${L}/></g></svg>`,
    kingfisher: `<svg class="thing-art" viewBox="0 0 80 54" width="72" height="48"><path class="wing" d="M40 27C44 15 54 8 66 6C63 14 57 22 47 29Z" fill="#1d6fa3" stroke="#123f5c" stroke-width="1.2" ${L}/><path d="M53 31L68 28L66 37Z" fill="#1f86c0" stroke="#123f5c" stroke-width="1.2" ${L}/><path d="M20 31C24 24 36 23 48 26C56 28 58 32 54 36C46 41 30 41 24 38C21 36 19 34 20 31Z" fill="url(#lt-king)" stroke="#123f5c" stroke-width="1.2" ${L}/><path d="M38 40l-2 3.5M42 40l-1 3.5" stroke="#e0412f" stroke-width="1.8" ${L}/><circle cx="21" cy="27" r="8" fill="#2b9ed8" stroke="#123f5c" stroke-width="1.2"/><ellipse cx="20" cy="29.5" rx="4.5" ry="2.4" fill="#f2872a"/><ellipse cx="25.5" cy="32" rx="2.6" ry="1.6" fill="#fff"/><path d="M14 25.5L1 28.5L14 30.5Z" fill="#26292b" stroke="#111" stroke-width=".8" ${L}/><circle cx="18.5" cy="25.5" r="1.7" fill="#111"/><circle cx="19" cy="25" r=".55" fill="#fff"/><g fill="#9fe0ff" opacity=".8"><circle cx="22" cy="22" r=".9"/><circle cx="25" cy="23.5" r=".8"/><circle cx="19" cy="21.5" r=".7"/></g><g class="wing"><path d="M31 29C33 17 41 8 53 3C53 11 49 21 43 31Z" fill="url(#lt-kwing)" stroke="#123f5c" stroke-width="1.2" ${L}/><path d="M36 22l3-6M41 21l3-7M45 21l2-6" stroke="#8fdcff" stroke-width="1.1" opacity=".7" ${L}/></g></svg>`,
    branch: `<svg class="thing-art" viewBox="0 0 80 72" width="64" height="58"><path d="M80 0C68 9 58 19 49 30C42 39 33 47 22 52" fill="none" stroke="#5e4128" stroke-width="5" ${L}/><path d="M78 2C67 10 58 19 50 29" fill="none" stroke="#8b6844" stroke-width="1.6" opacity=".8" ${L}/><path d="M60 18C61 26 64 31 70 34M45 35C42 42 42 49 45 56M33 45C28 44 24 40 22 35M26 50C24 56 25 61 28 65" fill="none" stroke="#5e4128" stroke-width="2.4" ${L}/>${leaf(70, 34, 30)}${leaf(52, 26, -40)}${leaf(45, 56, 80)}${leaf(28, 65, 95)}${leaf(22, 35, -110)}${leaf(20, 52, 160)}${leaf(38, 44, 60)}${leaf(49, 45, 105)}${leaf(64, 22, -15)}<g opacity=".95">${leaf(66, 4, 170)}${leaf(72, 10, 120)}${leaf(58, 10, -160)}${leaf(76, 2, -170)}${leaf(70, 16, 60)}</g></svg>`,
    hat: `<svg class="thing-art" viewBox="0 0 80 54" width="70" height="47"><path d="M27 37C26 44 30 50 37 50C44 50 47 46 53 47C58 48 61 51 64 53" fill="none" stroke="#e0435a" stroke-width="2.4" ${L}/><path d="M12 35C22 42 58 42 68 35C58 39 22 39 12 35Z" fill="#b8913f"/><path d="M12 35L40 6L68 35C58 40 22 40 12 35Z" fill="url(#lt-straw)" stroke="#8a6a2f" stroke-width="1.3" ${L}/><path d="M40 7L30 38M40 7V39M40 7L50 38M40 7L21 36M40 7L59 36" stroke="#c9a456" stroke-width=".7" opacity=".5"/><path d="M19 28C30 31.5 50 31.5 61 28M26 21C34 23.5 46 23.5 54 21M33 14C37 15.5 43 15.5 47 14" fill="none" stroke="#b08a3c" stroke-width="1.1" opacity=".75" ${L}/><path d="M38 9L22 32" fill="none" stroke="#fff7d8" stroke-width="2.2" opacity=".55" ${L}/><path d="M12 35C22 40 58 40 68 35" fill="none" stroke="#8a6a2f" stroke-width="1.5" ${L}/></svg>`,
    // A clothesline tied to something out of sight above: a striped tee, shorts, a towel, wooden pegs.
    laundry: `<svg class="thing-art" viewBox="0 0 80 54" width="72" height="48"><path d="M0 0C14 16 66 16 80 0" fill="none" stroke="#7d5f43" stroke-width="1.5" ${L}/><path d="M10 8L15.5 8.8Q20.5 13.2 25.5 10.4L31 11.5L36 18L31.5 20.6L29.6 17.6V32.4Q21.5 34 13.6 32.2V16.8L11 19.6L5.8 16.2Z" fill="#f7a999" stroke="#c4685a" stroke-width="1.2" ${L}/><path d="M14 24.5H29.2M14 28.3H29.2" stroke="#fff" stroke-width="1.6" opacity=".65"/><path d="M15.5 8.8Q20.5 13.2 25.5 10.4" fill="none" stroke="#c4685a" stroke-width="1.6" ${L}/><path d="M37.5 12L51.5 11.3L53.6 29.2L46.4 30.2L44.6 19.8L42.8 30.4L35.6 29.6Z" fill="#9fcdee" stroke="#4f86ad" stroke-width="1.2" ${L}/><path d="M37.6 15L51.7 14.3" stroke="#4f86ad" stroke-width="1.1" opacity=".7"/><path d="M56.5 10.7L68.5 7.5L70 26.5L58 28.6Z" fill="#ffe08a" stroke="#c9a03e" stroke-width="1.2" ${L}/><path d="M57 15.4L69 12.6M57.6 23.6L69.7 21.4" stroke="#f2967a" stroke-width="1.6"/><path d="M59.5 28.3V31M62.5 27.8V30.5M65.5 27.3V30M68.5 26.8V29.4" stroke="#c9a03e" stroke-width=".9" ${L}/><path d="M13.6 6.5V10.8M28.6 9.4V13.8M39 9.8V14.3M50.5 9.4V13.8M58.8 8.2V12.6M67 5.8V10.2" stroke="#c98a4a" stroke-width="2.2" ${L}/></svg>`,
    // A paper kite diving nose first toward the oncoming ducks, its bowed tail streaming behind.
    paperkite: `<svg class="thing-art" viewBox="0 0 80 54" width="72" height="48"><path d="M22 27Q38 12 56 0" fill="none" stroke="#f6f1e2" stroke-width=".9" opacity=".9"/><path d="M50 22C56 17 60 27 66 22S74 15 79 19" fill="none" stroke="#e9746a" stroke-width="1.3" ${L}/>${bow(57.5, 21.8, '#8fd0ee')}${bow(67.6, 20.7, '#ffd36e')}${bow(75.7, 17.1, '#8fd0ee')}<path d="M8 30L19.2 12.6L50 22Z" fill="#f7907f"/><path d="M8 30L50 22L24.8 42Z" fill="#ffd36e"/><path d="M8 30L19.2 12.6L50 22L24.8 42Z" fill="none" stroke="#b4553f" stroke-width="1.3" ${L}/><path d="M8 30L50 22M19.2 12.6L24.8 42" stroke="#8a6238" stroke-width="1.2" ${L}/><path d="M12 27.5L18.5 17.5" stroke="#fff" stroke-width="1.8" opacity=".55" ${L}/></svg>`,
    // A bamboo monkey bridge: the walking pole rests in crossed legs standing in the water, a handrail above.
    monkeybridge: `<svg class="thing-art" viewBox="0 0 80 70" width="72" height="63"><path d="M-2 66Q9 62.5 20 66M60 66Q71 62.5 82 66" fill="none" stroke="#effffb" stroke-width="1.6" opacity=".85" ${L}/><path d="M0 66L14 14M18 66L4 14M80 66L66 14M62 66L76 14" stroke="#a88c3e" stroke-width="3.2" ${L}/><path d="M1 64L14.4 15M79 64L65.6 15" stroke="#e8d68e" stroke-width="1" opacity=".8" ${L}/><path d="M12 15Q40 21 68 15" fill="none" stroke="#a88c3e" stroke-width="2.6" ${L}/><path d="M12 14.4Q40 20.2 68 14.4" fill="none" stroke="#efe0a0" stroke-width=".9" opacity=".8" ${L}/><path d="M2 29Q40 34 78 29L78 33.6Q40 38.6 2 33.6Z" fill="url(#lt-bamboo)" stroke="#7a6326" stroke-width="1.2" ${L}/><path d="M4 30.3Q40 35.1 76 30.3" fill="none" stroke="#fbf1c0" stroke-width="1" opacity=".75" ${L}/><path d="M16 30.4V35M30 31.2V35.8M44 31.4V36M58 30.9V35.5" stroke="#8a7430" stroke-width="1.2" ${L}/><g fill="#7a5c3a"><circle cx="9" cy="32" r="2.3"/><circle cx="71" cy="32" r="2.3"/><circle cx="13.4" cy="15.6" r="1.6"/><circle cx="66.6" cy="15.6" r="1.6"/></g></svg>`,
    // Brake: it comes down or crosses right ahead, over the red ring where it lands.
    // A coconut tumbling from a palm frond, speed streaks above it, its dotted path down to the ring.
    coconut: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><path d="M82 -2C74 0 66 4 58 10" fill="none" stroke="#6b8a3a" stroke-width="2" ${L}/><path d="M77 0L75.5 9M73 1.6L70.5 10.5M69 3.4L65.5 11.8M65 5.6L60.5 12.6M61 8L56 13" stroke="#77b14e" stroke-width="2.6" ${L}/><path d="M40 40V50" ${TRAIL}/><g class="fall"><path d="M34 3.5V9M40 1V7.5M46 3.5V9" stroke="#fff" stroke-width="1.6" opacity=".75" ${L}/><g transform="rotate(-14 40 25)"><path d="M40.5 12.5L41.5 8.5" stroke="#6b4a24" stroke-width="2.2" ${L}/><path d="M40 12C47.5 12 52.5 18 52.5 25C52.5 32.5 47 37.5 40 37.5C33 37.5 27.5 32.5 27.5 25C27.5 18 32.5 12 40 12Z" fill="url(#lt-coco)" stroke="#5e3a1e" stroke-width="1.4" ${L}/><path d="M33.5 16.5C31 22 31 29 34 33.5M40 13V36.5M46.5 16.5C49 22 49 29 46 33.5" fill="none" stroke="#4a2c14" stroke-width="1" opacity=".35" ${L}/><g fill="#3a2210"><ellipse cx="37" cy="17.2" rx="1.3" ry="1"/><ellipse cx="43" cy="17.2" rx="1.3" ry="1"/><ellipse cx="40" cy="20" rx="1.3" ry="1"/></g><ellipse cx="34.5" cy="22" rx="3" ry="5" fill="#fff3dc" opacity=".35" transform="rotate(20 34.5 22)"/></g></g></svg>`,
    // A wooden ghe with a painted eye on the bow, a rower in a conical hat at the stern.
    ferry: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="40" cy="48" rx="38" ry="6" fill="#0f5a5a" opacity=".28"/><path d="M58.5 35L60.5 22.5H66.5L68.5 35Z" fill="#7d93c4" stroke="#4a5d8a" stroke-width="1.1" ${L}/><circle cx="63.5" cy="19.5" r="3.2" fill="#f4cda6" stroke="#b07a52" stroke-width=".9"/><path d="M55.5 19L63.5 9.5L71.5 19Q63.5 21.5 55.5 19Z" fill="url(#lt-straw)" stroke="#8a6a2f" stroke-width="1.1" ${L}/><path d="M3 31C12 36 60 36 77 30C76 37 71 45 62 47.5H18C10 45.5 5 39 3 31Z" fill="url(#lt-hull)" stroke="#5b3d24" stroke-width="1.4" ${L}/><path d="M5 33.4C14 38.2 60 38.2 75.6 32.4" fill="none" stroke="#7cc8c4" stroke-width="2.4" ${L}/><path d="M9 40.5C20 43.5 58 43.5 72 38.5M14 44.8C26 46.8 56 46.8 67 43.6" fill="none" stroke="#4a3019" stroke-width="1" opacity=".4" ${L}/><path d="M8 38.6Q12 35.4 16 38.6Q12 41.8 8 38.6Z" fill="#fff" stroke="#d9483b" stroke-width="1.1" ${L}/><circle cx="12.4" cy="38.6" r="1.5" fill="#1b2226"/><path d="M66 24L50 49" stroke="#8a6238" stroke-width="1.8" ${L}/><path d="M51.6 46.5L47.8 52.5" stroke="#a8784a" stroke-width="4.2" ${L}/>${FOAM}</svg>`,
    // A cast net opening as it drops: a mesh bell from the thrower's rope, lead weights round its mouth.
    castnet: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><path d="M40 8Q30 0 12 -1" fill="none" stroke="#b89a68" stroke-width="1.4" ${L}/><path d="M8 40C20 34 60 34 72 40" fill="none" stroke="#a08a5c" stroke-width="1.1" opacity=".5" ${L}/><path d="M40 8C31 14 15 27 8 40C20 47 60 47 72 40C65 27 49 14 40 8Z" fill="url(#lt-mesh)" stroke="#a08a5c" stroke-width="1.3" ${L}/><path d="M40 8C35 20 26 34 18 44M40 8C37 22 32 36 28 45.5M40 8V46.5M40 8C43 22 48 36 52 45.5M40 8C45 20 54 34 62 44M30 17Q40 20 50 17M22 26Q40 31 58 26M15 33.5Q40 40 65 33.5" fill="none" stroke="#fff6dc" stroke-width="1.1" opacity=".9" ${L}/><g fill="#9aa4ad" stroke="#5f6a73" stroke-width=".6"><circle cx="8" cy="40" r="1.7"/><circle cx="13.7" cy="42.3" r="1.7"/><circle cx="21.4" cy="43.9" r="1.7"/><circle cx="30.4" cy="44.9" r="1.7"/><circle cx="40" cy="45.3" r="1.7"/><circle cx="49.6" cy="44.9" r="1.7"/><circle cx="58.6" cy="43.9" r="1.7"/><circle cx="66.3" cy="42.3" r="1.7"/><circle cx="72" cy="40" r="1.7"/></g><circle cx="40" cy="8" r="2.2" fill="#c9a86e" stroke="#8a6a3a" stroke-width=".8"/></svg>`,
    // A fish leaping across the lane: splash where it left, dotted arc to where it lands.
    leapfish: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><path d="M9 45Q11 32 19 23" ${TRAIL}/><path d="M61 25Q69 31 71 43" ${TRAIL}/><path d="M2 47Q9 41 16 47" fill="none" stroke="#f0fffd" stroke-width="2" ${L}/><g fill="#e8fbff"><circle cx="5" cy="40" r="1.3"/><circle cx="10" cy="37" r="1.5"/><circle cx="14.5" cy="41" r="1.1"/></g><ellipse cx="71" cy="47" rx="7" ry="2" fill="none" stroke="#f0fffd" stroke-width="1.2" opacity=".7"/><g class="fall"><g transform="rotate(14 40 18)"><path d="M25 20L14 11.5L17.5 20L14 28.5Z" fill="#ffb37a" stroke="#c4622e" stroke-width="1.1" ${L}/><path d="M35 11.5C38 5.5 45 5 48.5 11.5Z" fill="#ffb37a" stroke="#c4622e" stroke-width="1" ${L}/><path d="M38 24.5L35 29.5L42 25.3Z" fill="#ffb37a" stroke="#c4622e" stroke-width=".9" ${L}/><path d="M24 20C28 12 40 9 50 12.5C54 14 57 16.5 58.5 19.5C55.5 22.5 50 25.5 42 25.5C34 25.5 28 23.5 24 20Z" fill="url(#lt-fish)" stroke="#c4622e" stroke-width="1.3" ${L}/><path d="M49 14C47 17 47 21 49.5 23.5" fill="none" stroke="#c4622e" stroke-width="1" opacity=".7" ${L}/><path d="M33 15.5Q35 18 33 20.5M38.5 14.5Q40.5 17.5 38.5 20.5M44 14Q46 17 44 20" fill="none" stroke="#fff4e0" stroke-width="1" opacity=".7" ${L}/><circle cx="53.5" cy="17" r="1.8" fill="#1b2226"/><circle cx="54" cy="16.5" r=".6" fill="#fff"/><path d="M57.5 21C56.5 21.5 55.5 21.5 54.5 21" fill="none" stroke="#c4622e" stroke-width=".9" ${L}/></g></g></svg>`,
    // Dash: it chases the duck from behind, over the dark swirl at the water line (app.js keeps it at the duck's tail).
    // A whirlpool seen side on: a two-armed spiral of foam laid flat on the water (.spin turns it), a leaf caught in it.
    whirlpool: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="40" cy="45" rx="39" ry="11" fill="url(#lt-whirl)"/><g transform="translate(40 45) scale(1 .34)"><g class="spin"><path d="M34 0A31 31 0 0 1 0 28A25 25 0 0 1 -22 0A19 19 0 0 1 0 -16A13 13 0 0 1 10 0A8 8 0 0 1 0 5M-34 0A31 31 0 0 1 0 -28A25 25 0 0 1 22 0A19 19 0 0 1 0 16A13 13 0 0 1 -10 0A8 8 0 0 1 0 -5" fill="none" stroke="#effffc" stroke-width="3.4" opacity=".9" ${L}/>${leaf(14, 20, 150)}</g></g><ellipse cx="40" cy="45" rx="4.5" ry="1.6" fill="#073640"/><path d="M3 42Q8 38 13 40M67 40Q72 38 77 42" fill="none" stroke="#f6ffff" stroke-width="1.6" opacity=".8" ${L}/></svg>`,
    // A crocodile's open jaws rising out of the water (.jaw snaps), round friendly teeth, a big yellow eye.
    croc: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="40" cy="48" rx="34" ry="6" fill="#0f5a5a" opacity=".3"/><path d="M35.5 44L39.2 26Q45 24.5 48.8 28.9Z" fill="#f3a5a0"/><path d="M37 42Q41 33 46 31Q43 36 37 42Z" fill="#e98580"/><path d="M17 46C16 32 24 16 33 7C35 5 38 3 40.5 4C43 5 43.5 7.5 42.5 10L35.5 44Z" fill="url(#lt-croc)" stroke="#3f5a2a" stroke-width="1.3" ${L}/><path d="M41.6 13.2L44.6 15.6L40.9 16.8ZM40.2 20.2L43.2 22.6L39.5 23.8ZM38.8 27.2L41.8 29.6L38.1 30.8ZM37.3 34.2L40.3 36.6L36.6 37.8Z" fill="#fffaf0" stroke="#a8a090" stroke-width=".5" ${L}/><g fill="#5d8236" opacity=".55"><circle cx="27" cy="22" r="1.4"/><circle cx="31" cy="15" r="1.2"/><circle cx="25" cy="38" r="1.5"/></g><g fill="#2f4a20"><circle cx="38" cy="6.6" r=".9"/><circle cx="40.3" cy="5.8" r=".9"/></g><g class="jaw"><path d="M36 44L61 14.5C63 13 66 13.5 66.5 16C66 19 63 24 58 30C53 36 49 42 47 47Z" fill="url(#lt-croc)" stroke="#3f5a2a" stroke-width="1.3" ${L}/><path d="M65.5 17.5C62.5 24.5 56 33 48 45.5" fill="none" stroke="#eef2c0" stroke-width="2.2" opacity=".7" ${L}/><path d="M42.2 36.6L41.2 33.2L44.8 33.6ZM47.2 30.8L46.2 27.3L49.8 27.8ZM52.2 24.9L51.2 21.4L54.8 21.9ZM56.7 19.5L55.7 16.1L59.3 16.5Z" fill="#fffaf0" stroke="#a8a090" stroke-width=".5" ${L}/></g><circle cx="20.5" cy="31" r="6" fill="url(#lt-croc)" stroke="#3f5a2a" stroke-width="1.2"/><circle cx="20" cy="30.5" r="3.6" fill="#f7e27a"/><ellipse cx="20.4" cy="30.5" rx="1" ry="2.6" fill="#1b2226"/><circle cx="19" cy="29.2" r=".8" fill="#fff"/><path d="M9 46Q12 39 17 43M50 46Q54 39 59 43" fill="none" stroke="#f4fffd" stroke-width="2" ${L}/><g fill="#eafcff"><circle cx="12" cy="36" r="1.3"/><circle cx="56" cy="36" r="1.2"/><circle cx="60" cy="40" r=".9"/></g>${FOAM}</svg>`,
    // A wave crest rolling forward after the ducks, its lip curling over, spray flying ahead.
    chasewave: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="42" cy="48" rx="37" ry="6" fill="#0f5a5a" opacity=".25"/><path d="M48 20.5C41.5 25 40.5 37 46 47H63C66 42 66.5 36 64 31.2C59.5 30.5 57 27 59 23.6C55.5 21 51.5 20 48 20.5Z" fill="#1f6f7d" opacity=".22"/><path d="M1 47C9 44 17 37 23 27C29 16 39 8.5 51.5 8.5C62 8.5 70 14.5 71.5 22C72.5 27.5 69 31 64.5 31C60 31 57.5 27.5 59 24C60.5 21 63.5 21.5 64 24C61 18.5 54 17 48 20.5C40.5 25.5 39.5 38 46 47Z" fill="url(#lt-wave)" stroke="#2f8a9a" stroke-width="1.3" ${L}/><path d="M8 43.5C14 40 19 35 22.5 29.5M15 45.5C22 41.5 27 35 30 29" fill="none" stroke="#e6fffb" stroke-width="1.2" opacity=".45" ${L}/><path d="M45 23C40.5 28 40 36 42.5 44M53 19C48.5 22.5 47.5 29 49 35" fill="none" stroke="#dcfbf7" stroke-width="1.2" opacity=".6" ${L}/><path d="M17 34.5C25 19 37 9.5 51.5 9.5C61.5 9.5 69.5 15 71 22" fill="none" stroke="#f6ffff" stroke-width="3" opacity=".9" ${L}/><path d="M71 22C72 27 68.8 30.4 64.6 30.4C60.6 30.4 58.4 27.2 59.6 24.4C60.8 22 63.4 22 64 24" fill="none" stroke="#fff" stroke-width="2.2" ${L}/><g fill="#fff"><circle cx="74.5" cy="29" r="1.4"/><circle cx="77.5" cy="23.5" r="1"/><circle cx="70.5" cy="35" r="1.1"/><circle cx="76" cy="34" r=".8"/></g>${FOAM}</svg>`,
    // A fishing net hauled up from below by ropes from behind: cork floats on its head rope, a fish caught inside, drips.
    dragnet: `<svg class="thing-art" viewBox="0 0 80 56" width="80" height="56"><ellipse cx="40" cy="48" rx="36" ry="6" fill="#0f5a5a" opacity=".28"/><path d="M12 30L-2 4M66 20L18 -4" fill="none" stroke="#b89a68" stroke-width="1.5" ${L}/><path d="M12 30Q36 12 66 20C70.5 30 69 40 64 47H16C12 42 10.5 36 12 30Z" fill="url(#lt-mesh)" stroke="#a08a5c" stroke-width="1.2" ${L}/><path d="M40 39C43 35 49 35 52 38C49 41 43 41 40 39ZM40 39L36.5 36.5V41.5Z" fill="#cfe3ea" stroke="#6f8e9a" stroke-width=".9" ${L}/><circle cx="49" cy="37.6" r=".7" fill="#1b2226"/><path d="M12 30Q36 12 66 20" fill="none" stroke="#b89a68" stroke-width="2" ${L}/><g fill="url(#lt-float)" stroke="#b4582a" stroke-width=".8"><ellipse cx="21.8" cy="23.8" rx="3.4" ry="2.4" transform="rotate(-27 21.8 23.8)"/><ellipse cx="32.2" cy="19.8" rx="3.4" ry="2.4" transform="rotate(-16 32.2 19.8)"/><ellipse cx="43" cy="17.8" rx="3.4" ry="2.4" transform="rotate(-5 43 17.8)"/><ellipse cx="54.2" cy="17.8" rx="3.4" ry="2.4" transform="rotate(6 54.2 17.8)"/></g><g fill="#effffd"><path d="M26 31Q27.6 33.8 26 35Q24.4 33.8 26 31Z"/><path d="M56 27Q57.6 29.8 56 31Q54.4 29.8 56 27Z"/><path d="M38 28Q39.4 30.4 38 31.4Q36.6 30.4 38 28Z"/></g><path d="M7 46Q11 41 15 45M63 45Q68 40 73 46" fill="none" stroke="#f4fffd" stroke-width="2" ${L}/>${FOAM}</svg>`,
    // Runes.
    spark: `<svg class="thing-art" viewBox="0 0 46 50" width="46" height="50"><circle cx="23" cy="25" r="22" fill="#ffe680" opacity=".38"/><path d="M23 5L39 14V35L23 45L7 35V14Z" fill="url(#lt-spark)" stroke="#a8650b" stroke-width="2" ${L}/><path d="M23 5L39 14L23 23L7 14Z" fill="#fff3b8" opacity=".75"/><path d="M25 15L15 29H22L20 39L31 24H24Z" fill="#fff" stroke="#c46f00" stroke-width="1.3" ${L}/></svg>`,
    pearl: `<svg class="thing-art" viewBox="0 0 40 40" width="36" height="36"><circle cx="20" cy="20" r="19" fill="#bff0ff" opacity=".35"/><circle cx="20" cy="21" r="12" fill="url(#lt-pearl)" stroke="#3a86b8" stroke-width="1.6"/><ellipse cx="15.5" cy="16" rx="4" ry="2.6" fill="#fff" opacity=".9" transform="rotate(-30 15.5 16)"/><circle class="bubble" cx="28" cy="9" r="2.2" fill="none" stroke="#e9fbff" stroke-width="1.3"/><circle class="bubble b2" cx="23" cy="5" r="1.5" fill="none" stroke="#e9fbff" stroke-width="1.2"/></svg>`,
  };
  const stops = list => list.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
  const linear = (id, [x1, y1, x2, y2], list) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;
  const radial = (id, [cx, cy, r], list) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`;
  // Gradients shared by every drawing, added to the page once.
  const DEFS = '<svg class="lane-art-defs" width="0" height="0" aria-hidden="true"><defs>'
    + radial('lt-rock', [0.38, 0.22, 0.9], [[0, '#f6e6c6'], [0.45, '#d6b78e'], [1, '#a5815d']])
    + linear('lt-bark', [0, 0, 0, 1], [[0, '#a8784a'], [0.5, '#8a5c34'], [1, '#6b4428']])
    + radial('lt-leaf', [0.4, 0.3, 0.8], [[0, '#b2e27a'], [0.55, '#5aa63c'], [1, '#2f6b24']])
    + linear('lt-leaf2', [0, 0, 1, 1], [[0, '#8fca5a'], [1, '#4f8f34']])
    + radial('lt-shell', [0.42, 0.3, 0.8], [[0, '#b5cf74'], [0.55, '#6e8f3e'], [1, '#4c6a2c']])
    + linear('lt-barrel', [0, 0, 1, 0], [[0, '#7a4e2b'], [0.4, '#b98450'], [1, '#7a4e2b']])
    + linear('lt-bird', [0, 0, 0, 1], [[0, '#fff'], [1, '#d3dce1']])
    + linear('lt-wing', [0, 1, 1, 0], [[0, '#f7fafb'], [1, '#b3c1c9']])
    + linear('lt-wing-far', [0, 1, 1, 0], [[0, '#d4dde2'], [1, '#93a3ad']])
    + linear('lt-king', [0, 0, 0, 1], [[0, '#2aa3df'], [0.5, '#1f86c0'], [0.62, '#f2872a'], [1, '#e5701c']])
    + linear('lt-kwing', [0, 1, 1, 0], [[0, '#3cb6ee'], [1, '#1a6ea3']])
    + linear('lt-straw', [0, 0, 1, 1], [[0, '#f7e3a6'], [0.5, '#e2c06b'], [1, '#c99d45']])
    + radial('lt-spark', [0.4, 0.35, 0.75], [[0, '#fff6c2'], [0.5, '#ffc93a'], [1, '#e58e00']])
    + radial('lt-pearl', [0.38, 0.35, 0.7], [[0, '#fff'], [0.55, '#d6f1ff'], [1, '#7cc2ec']])
    + radial('lt-float', [0.38, 0.32, 0.75], [[0, '#ffe3c2'], [0.5, '#ffad6b'], [1, '#e27a3c']])
    + linear('lt-sandal', [0, 0, 0, 1], [[0, '#dff3fc'], [1, '#8cc8e8']])
    + linear('lt-basket', [0, 0, 0, 1], [[0, '#f2d79c'], [0.55, '#d8aa5f'], [1, '#b0803e']])
    + linear('lt-bamboo', [0, 0, 0, 1], [[0, '#efe0a0'], [0.5, '#cdb35a'], [1, '#9a8238']])
    + radial('lt-coco', [0.38, 0.3, 0.8], [[0, '#c9a074'], [0.5, '#8e6038'], [1, '#5e3a1e']])
    + linear('lt-hull', [0, 0, 0, 1], [[0, '#c99260'], [0.5, '#a06a3c'], [1, '#734828']])
    + linear('lt-fish', [0, 0, 0, 1], [[0, '#ffc785'], [0.5, '#ff9e60'], [0.78, '#ffd6ad'], [1, '#fff3e2']])
    // The whirlpool's dip fades out to clear water at its edge.
    + radial('lt-whirl', [0.5, 0.5, 0.5], [[0, '#0b4651'], [0.35, '#25808c'], [0.7, '#5dbdc0'], [1, '#5dbdc000']])
    + linear('lt-croc', [0, 0, 1, 1], [[0, '#b8d882'], [0.5, '#88b254'], [1, '#5f8b3c']])
    + linear('lt-wave', [0.7, 0, 0.2, 1], [[0, '#cbf5f0'], [0.45, '#82d8d7'], [1, '#3ba4b1']])
    // Net mesh (cast net, drag net): pale cords on a faint fill, so the water shows through.
    + '<pattern id="lt-mesh" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#fffaf0" fill-opacity=".22"/><path d="M0 2.5H5M2.5 0V5" stroke="#fff8e6" stroke-width=".7" stroke-opacity=".9"/></pattern>'
    + '</defs></svg>';
  // Each key's drawings: name and icon for the dodge pad, what the commentator calls it, the colour of its chips on a hit.
  const POOLS = {
    up: [
      { look: 'rock', name: 'Tảng đá', icon: '🪨', said: 'tảng đá', chips: '#8e948c' },
      { look: 'log', name: 'Khúc gỗ trôi', icon: '🪵', said: 'khúc gỗ trôi', chips: '#8a5c34' },
      { look: 'hyacinth', name: 'Bè lục bình', icon: '🌸', said: 'bè lục bình', chips: '#5d9a3a' },
      { look: 'turtle', name: 'Rùa nổi', icon: '🐢', said: 'con rùa', chips: '#6e8f3e' },
      { look: 'barrel', name: 'Thùng gỗ trôi', icon: '🛢️', said: 'thùng gỗ trôi', chips: '#8a5c34' },
      { look: 'float', name: 'Phao lưới cá', icon: '🎣', said: 'phao lưới cá', chips: '#ffad6b' },
      { look: 'sandal', name: 'Dép tổ ong trôi', icon: '🩴', said: 'chiếc dép tổ ong', chips: '#8cc8e8' },
      { look: 'basket', name: 'Rổ tre trôi', icon: '🧺', said: 'cái rổ tre', chips: '#d8aa5f' }],
    down: [
      { look: 'gull', name: 'Hải âu sà', icon: '🐦', said: 'con hải âu', chips: '#f4f8fa' },
      { look: 'kingfisher', name: 'Bói cá lao', icon: '🐦', said: 'con bói cá', chips: '#2b9ed8' },
      { look: 'branch', name: 'Cành cây thấp', icon: '🌿', said: 'cành cây thấp', chips: '#5d9a3a' },
      { look: 'hat', name: 'Nón lá bay', icon: '👒', said: 'chiếc nón lá bay', chips: '#e2c06b' },
      { look: 'laundry', name: 'Dây phơi đồ', icon: '👕', said: 'dây phơi đồ', chips: '#f7a999' },
      { look: 'paperkite', name: 'Diều giấy sà', icon: '🪁', said: 'con diều giấy', chips: '#ffd36e' },
      { look: 'monkeybridge', name: 'Cầu khỉ', icon: '🌉', said: 'cầu khỉ', chips: '#cdb35a' }],
    left: [
      { look: 'coconut', name: 'Dừa rơi', icon: '🥥', said: 'trái dừa rơi', chips: '#8e6038' },
      { look: 'ferry', name: 'Ghe chạy ngang', icon: '🛶', said: 'chiếc ghe chạy ngang', chips: '#a06a3c' },
      { look: 'castnet', name: 'Chài quăng', icon: '🕸️', said: 'tấm chài quăng xuống', chips: '#fff6dc' },
      { look: 'leapfish', name: 'Cá nhảy vọt', icon: '🐟', said: 'con cá nhảy vọt', chips: '#ff9e60' }],
    right: [
      { look: 'whirlpool', name: 'Xoáy nước', icon: '🌀', said: 'xoáy nước', chips: '#effffc' },
      { look: 'croc', name: 'Cá sấu đớp', icon: '🐊', said: 'con cá sấu', chips: '#88b254' },
      { look: 'chasewave', name: 'Sóng đuổi', icon: '🌊', said: 'con sóng đuổi', chips: '#82d8d7' },
      { look: 'dragnet', name: 'Lưới kéo', icon: '🥅', said: 'tấm lưới kéo', chips: '#fff6dc' }]
  };
  const RUNES = { speed: { look: 'spark', said: 'rune tốc độ' }, bubble: { look: 'pearl', said: 'rune bong bóng' } };
  // Each key's tier, the marker's class: low (jump), high (dive), ahead (brake), behind (dash).
  const TIER = { up: 'low', down: 'high', left: 'ahead', right: 'behind' };
  // How an engine lane kind shows. `pick` (any whole number, e.g. from the race seed and the item's place) chooses the
  // drawing; tier: the key's, or the rune's own.
  function look(kind, pick = 0) {
    if (kind.rune) return { ...kind, ...RUNES[kind.rune], tier: RUNES[kind.rune].look };
    const pool = POOLS[kind.key], n = Math.abs(Math.trunc(pick)) % pool.length;
    return { ...kind, ...pool[n], tier: TIER[kind.key] };
  }
  // What lies on the water under a thing, so its key shows at a glance: a high thing's shadow, the red ring where a
  // brake thing comes down, the dark swirl a dash thing rises from. The pearl gets a ring on the surface above it.
  const MARK = Object.fromEntries([['spark', 'shadow'], ...POOLS.down.map(p => [p.look, 'shadow']),
    ...POOLS.left.map(p => [p.look, 'landing']), ...POOLS.right.map(p => [p.look, 'swirl'])]);
  function html(name) {
    return (MARK[name] ? `<i class="thing-${MARK[name]}"></i>` : '') + ART[name] + (name === 'pearl' ? '<i class="thing-surface"></i>' : '');
  }
  // Hà Bá, the river god who announces each race's kì ngộ (chaos-v12): crowned, white-bearded, trident raised, rising
  // out of the waves in a glow. Self-contained (its own gradients), drawn once per race on the countdown card.
  const GOD = `<svg class="god-svg" viewBox="0 0 120 130" width="120" height="130" aria-hidden="true"><defs><radialGradient id="hb-glow"><stop offset="0" stop-color="#fff6c4" stop-opacity=".95"/><stop offset=".6" stop-color="#ffe27a" stop-opacity=".35"/><stop offset="1" stop-color="#ffe27a" stop-opacity="0"/></radialGradient><linearGradient id="hb-robe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f9e8f"/><stop offset="1" stop-color="#16645e"/></linearGradient><linearGradient id="hb-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe680"/><stop offset="1" stop-color="#d99a1e"/></linearGradient><linearGradient id="hb-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fd0e0"/><stop offset="1" stop-color="#2a8fb0"/></linearGradient></defs>`
    + `<circle cx="60" cy="50" r="52" fill="url(#hb-glow)"/>`
    + `<path d="M97 14V112" stroke="#8a5a1e" stroke-width="3.4" ${L}/><path d="M87 8V20Q87 26 97 26Q107 26 107 20V8M97 4V26" fill="none" stroke="url(#hb-gold)" stroke-width="3.2" ${L}/><path d="M85 9L87 3L89 9M95 5L97 -1L99 5M105 9L107 3L109 9" fill="url(#hb-gold)" stroke="#b37a12" stroke-width=".8" ${L}/>`
    + `<path d="M30 112C30 84 40 64 60 62C80 64 90 84 90 112Z" fill="url(#hb-robe)" stroke="#0f4f4a" stroke-width="1.4" ${L}/><path d="M60 64L52 112M60 64L68 112" stroke="#e7c766" stroke-width="2" opacity=".85" ${L}/>`
    + `<path d="M78 70C86 62 90 48 95 40" fill="none" stroke="#1f7d72" stroke-width="9" ${L}/><circle cx="96" cy="40" r="5.2" fill="#f2c9a0" stroke="#9c6b45" stroke-width="1"/>`
    + `<circle cx="60" cy="40" r="16" fill="#f4cfa6" stroke="#9c6b45" stroke-width="1.2"/><path d="M44 42C42 60 50 84 60 90C70 84 78 60 76 42C72 50 66 52 60 52C54 52 48 50 44 42Z" fill="#fbfbf6" stroke="#c9c6b8" stroke-width="1.1" ${L}/><path d="M52 50Q60 56 68 50" fill="none" stroke="#c9c6b8" stroke-width="1.2" ${L}/><path d="M53 58Q60 66 67 58M55 68Q60 76 65 68" fill="none" stroke="#dcd9cc" stroke-width="1" ${L}/>`
    + `<path d="M47 33Q52 29 57 33M63 33Q68 29 73 33" fill="none" stroke="#fbfbf6" stroke-width="3.2" ${L}/><path d="M50 38Q53 40.5 56 38M64 38Q67 40.5 70 38" fill="none" stroke="#3b2a1e" stroke-width="1.6" ${L}/><circle cx="51" cy="44" r="2.6" fill="#f2a08f" opacity=".6"/><circle cx="69" cy="44" r="2.6" fill="#f2a08f" opacity=".6"/><path d="M57 46Q60 48 63 46" fill="none" stroke="#9c6b45" stroke-width="1.2" ${L}/>`
    + `<path d="M45 28L47 14L53 22L60 10L67 22L73 14L75 28Z" fill="url(#hb-gold)" stroke="#b37a12" stroke-width="1.2" ${L}/><circle cx="60" cy="21" r="2.4" fill="#4fd1c5" stroke="#1f7d72" stroke-width=".8"/><path d="M45 28H75" stroke="#b37a12" stroke-width="2" ${L}/>`
    + `<path d="M0 108Q10 98 20 106T40 104T60 108T80 102T100 106T120 100V130H0Z" fill="url(#hb-sea)"/><path d="M0 116Q12 108 24 115T48 113T72 117T96 111T120 114V130H0Z" fill="#2a8fb0" opacity=".85"/><path d="M6 106Q14 101 20 106M44 104Q52 99 60 105M84 102Q92 97 100 104" fill="none" stroke="#f2ffff" stroke-width="2.4" ${L}/></svg>`;
  // One god per kì ngộ (keyed by the rule's id), drawn like Hà Bá: chibi, soft gradients, a glow behind, a themed strip
  // at the bottom. Each god prefixes its own ids (kq-, tl-, ...) so several can sit in one page.
  const godSvg = (defs, body) => `<svg class="god-svg" viewBox="0 0 120 130" width="120" height="130" aria-hidden="true" ${L}><defs>${defs}</defs>${body}</svg>`;
  const lin = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const rad = (id, a, b) => `<radialGradient id="${id}"><stop offset="0" stop-color="${a}" stop-opacity=".95"/><stop offset=".6" stop-color="${b}" stop-opacity=".35"/><stop offset="1" stop-color="${b}" stop-opacity="0"/></radialGradient>`;
  const aura = (id, cy = 50, r = 52) => `<circle cx="60" cy="${cy}" r="${r}" fill="url(#${id})"/>`;
  const shape = (d, fill, edge, w = 1.2) => `<path d="${d}" fill="${fill}" stroke="${edge}" stroke-width="${w}"/>`;
  const line = (d, c, w = 1.2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  const limb = (d, c, edge, w = 9) => line(d, edge, w + 2.4) + line(d, c, w);
  const head = (x, y, r = 16) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f4cfa6" stroke="#9c6b45" stroke-width="1.2"/>`;
  const hand = (x, y, r = 5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f2c9a0" stroke="#9c6b45"/>`;
  const eye = (x, y) => `<circle cx="${x}" cy="${y}" r="2.5" fill="#2b1d14"/><circle cx="${x + .8}" cy="${y - .9}" r=".9" fill="#fff"/>`;
  const shut = (x, y) => line(`M${x - 3} ${y}Q${x} ${y + 2.5} ${x + 3} ${y}`, '#3b2a1e', 1.6);
  const blush = (x, y, r = 2.6) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f2a08f" opacity=".6"/>`;
  const twinkle = (x, y, s, c = '#fff8c8') => `<path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="${c}"/>`;
  const coin = (x, y, r = 5.5, g = 'tn-gold') => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${g})" stroke="#a8700f"/><rect x="${x - r * .3}" y="${y - r * .3}" width="${r * .6}" height="${r * .6}" fill="#b8801a"/>`;
  const flame = (x, h, y = 116) => shape(`M${x - 6} ${y}C${x - 7} ${y - h * .5} ${x - 2} ${y - h * .6} ${x} ${y - h}C${x + 2} ${y - h * .6} ${x + 7} ${y - h * .5} ${x + 6} ${y}Z`, 'url(#tg-fire)', '#c43a10', .9);
  const pearl = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#f6f3ff" stroke="#8f9cc4" stroke-width="1"/><circle cx="${x - r * .3}" cy="${y - r * .3}" r="${r * .3}" fill="#fff"/>`;
  // Rùa Thần Kim Quy (runes): the golden turtle rising from the lake, rune crystals and pearls floating around it.
  const KIM_QUY = godSvg(rad('kq-glow', '#fff6c4', '#ffd96a') + lin('kq-shell', '#ffe680', '#d99a1e') + lin('kq-skin', '#c4e89e', '#78b860') + lin('kq-lake', '#7fd6c8', '#2a8a86') + lin('kq-gem', '#e0fffb', '#38c4d4'),
    aura('kq-glow', 52)
    + `<circle cx="24" cy="30" r="12" fill="#fff6c4" opacity=".35"/>` + shape('M24 19L31 30L24 41L17 30Z', 'url(#kq-shell)', '#a8700f', 1) + line('M24 19V41M17 30H31', '#fff8d0', .7)
    + shape('M58 4L63 12L58 20L53 12Z', 'url(#kq-gem)', '#1f8a9a', 1) + pearl(42, 24, 4.5) + pearl(11, 60, 3.5) + pearl(110, 24, 3.2)
    + twinkle(36, 42, 3) + twinkle(72, 22, 2.5) + twinkle(100, 10, 3)
    + shape('M8 96C12 89 21 89 25 95C21 100 12 101 8 96Z', 'url(#kq-skin)', '#3f7a3a')
    + shape('M16 102C16 72 32 54 54 54C76 54 92 72 92 102Z', 'url(#kq-shell)', '#8a5a12', 1.4)
    + shape('M54 66L63 71V82L54 87L45 82V71Z', '#fff0a8', '#a8700f') + line('M54 66V55M63 71L76 61M63 82L84 92M45 71L32 61M45 82L24 92M54 87V102', '#a8700f', 1.3)
    + line('M27 74Q33 63 45 58', '#fff8d0', 2.4) + line('M13 102Q54 109 95 102', '#c98a16', 4)
    + limb('M80 94C84 82 86 72 88 62', '#a6d886', '#3f7a3a', 11)
    + shape('M86 86C92 80 98 74 106 66C110 72 104 84 92 92Z', 'url(#kq-skin)', '#3f7a3a')
    + `<circle cx="88" cy="46" r="15" fill="url(#kq-skin)" stroke="#3f7a3a" stroke-width="1.2"/><circle cx="84" cy="35" r="1.6" fill="#5f9a48" opacity=".6"/><circle cx="91" cy="33.5" r="1.2" fill="#5f9a48" opacity=".6"/>`
    + eye(82.5, 45) + eye(93.5, 45) + blush(79.5, 51) + blush(96.5, 51) + line('M85 51.5Q88 54 91 51.5', '#3f6b28')
    + `<path d="M0 102Q15 96 30 102T60 102T90 102T120 102V130H0Z" fill="url(#kq-lake)"/><path d="M0 114Q20 109 40 114T80 114T120 114V130H0Z" fill="#2a8a86" opacity=".7"/>`
    + line('M4 106Q12 102 20 106M36 108Q46 104 56 108M96 106Q104 102 112 106', '#effff8', 2));
  // Thiên Lôi (storm): the thunder god in indigo armour, the thunder axe raised, bolts flying, storm clouds below.
  const THIEN_LOI = godSvg(rad('tl-glow', '#e8ecff', '#8c9cff') + lin('tl-armor', '#5d64cc', '#262a70') + lin('tl-gold', '#ffe680', '#d99a1e') + lin('tl-blade', '#e6ecf8', '#6f7c9c') + lin('tl-cloud', '#727799', '#2c3056'),
    aura('tl-glow')
    + shape('M24 6L12 30H20L13 50L33 22H24L31 6Z', '#ffe14d', '#c78a00', 1) + shape('M16 60L10 72H15L11 84L23 68H17L21 60Z', '#ffe14d', '#c78a00', 1)
    + shape('M32 112C32 86 42 66 60 64C78 66 88 86 88 112Z', 'url(#tl-armor)', '#161a4a', 1.4)
    + shape('M58 72L54 82H59L56 92L66 79H61L64 72Z', '#ffe14d', '#c78a00', .8) + line('M35 98Q60 105 85 98', '#e9b83a', 4)
    + `<circle cx="42" cy="73" r="7" fill="url(#tl-gold)" stroke="#a8700f"/><circle cx="78" cy="73" r="7" fill="url(#tl-gold)" stroke="#a8700f"/>`
    + limb('M44 75C36 82 34 90 37 96', '#3c42a0', '#161a4a') + hand(37, 97)
    + `<g transform="translate(92 26) rotate(35)">` + line('M0 -4V96', '#5e3816', 5.6) + line('M0 -4V96', '#9a6232', 3.6)
    + shape('M-1 6L-9 10L-1 15Z', '#7c89a8', '#3a4460', 1) + shape('M1 -4C10 -12 21 -10 24 0C26 8 26 16 24 24C21 32 10 34 1 26Z', 'url(#tl-blade)', '#3a4460') + line('M24 0C26 8 26 16 24 24', '#ffe14d', 2) + '<circle cx="8" cy="11" r="2" fill="#3a4460"/>'
    + `<rect x="-3.5" y="-5" width="7" height="9" rx="2" fill="url(#tl-gold)" stroke="#a8700f"/></g>`
    + limb('M78 75C82 66 80 56 77 50', '#3c42a0', '#161a4a') + hand(77, 48)
    + shape('M46 36L33 30L39 41L31 48L46 48Z', '#262a62', '#121640', 1) + shape('M74 36L87 30L81 41L89 48L74 48Z', '#262a62', '#121640', 1)
    + head(60, 42) + shape('M43 38C43 24 51 19 60 19C69 19 77 24 77 38Z', 'url(#tl-armor)', '#161a4a') + line('M42 37.5H78', '#e9b83a', 3.4)
    + shape('M63 3L54 17H60L56 28L70 12H63L67 3Z', '#ffe14d', '#c78a00', 1)
    + line('M49 40L56 42.5M71 40L64 42.5', '#2b1d14', 2) + eye(53.5, 46) + eye(66.5, 46) + blush(50, 51) + blush(70, 51)
    + line('M55 52Q60 55 65 52', '#9c6b45') + shape('M57.4 53.1L58.2 55.4L59.2 53.5Z', '#fff', '#9c6b45', .6)
    + shape('M0 130V106C5 99 15 99 20 105C24 95 38 95 42 103C47 94 60 94 64 102C69 94 82 94 86 102C91 96 104 96 108 104C112 100 118 101 120 104V130Z', 'url(#tl-cloud)', '#1d2148')
    + line('M8 104Q14 100 20 104M44 101Q52 96 60 101M88 101Q96 97 104 102', '#9aa0c8', 1.6) + shape('M30 112L26 120H29L26 128L34 117H30L33 112Z', '#ffe14d', '#c78a00', .8));
  // Ông Bụt (comeback): the kind old hermit, long white beard, gnarled staff with a gourd, a lucky clover glowing in hand.
  const CLOVER = 'M0 0C-5 -3 -5 -8 -2 -8C-1 -8 0 -7 0 -6C0 -7 1 -8 2 -8C5 -8 5 -3 0 0Z';
  const ONG_BUT = godSvg(rad('bt-glow', '#fffbe8', '#ffe8a8') + lin('bt-robe', '#d0944f', '#8a5426') + lin('bt-mist', '#ffffff', '#cde4e8') + rad('bt-luck', '#f4ffb0', '#b8f070'),
    aura('bt-glow') + `<circle cx="60" cy="38" r="25" fill="#fff6d0" fill-opacity=".35" stroke="#ffe9a0" stroke-width="2.6"/>`
    + limb('M24 112C21 92 26 72 22 52C20 42 22 32 29 27C34 24 37 29 33 32C30 34 31 39 33 42', '#9a6232', '#5e3814', 3.6)
    + line('M22 42L28 46', '#8a5a1e', 1) + `<circle cx="29" cy="49" r="3.4" fill="#e3a64a" stroke="#8a5a1e"/><circle cx="29" cy="56" r="4.8" fill="#e3a64a" stroke="#8a5a1e"/>`
    + shape('M28 112C30 86 40 66 60 64C80 66 90 86 92 112Z', 'url(#bt-robe)', '#5e3814', 1.4) + line('M50 65L60 82L70 65', '#f3e3c0', 2.4)
    + limb('M44 74C36 76 30 74 25 71', '#b97a3e', '#5e3814') + hand(24, 70)
    + limb('M76 74C84 74 90 68 92 60', '#b97a3e', '#5e3814') + `<circle cx="94" cy="44" r="14" fill="url(#bt-luck)"/>` + line('M93 57Q94 52 94 44', '#2f8a3a', 1.4)
    + `<g transform="translate(94 43)" fill="#5fcf5a" stroke="#2f8a3a" stroke-width=".8">${[45, 135, 225, 315].map(a => `<path d="${CLOVER}" transform="rotate(${a})"/>`).join('')}</g>` + hand(92, 58)
    + twinkle(106, 34, 2.6) + twinkle(84, 30, 2)
    + head(60, 38) + `<ellipse cx="54" cy="28" rx="5" ry="2.8" fill="#fff" opacity=".45" transform="rotate(-20 54 28)"/>`
    + shape('M47 30C41 29 38 35 41 39C37 42 40 48 45 46Z', '#fbfbf6', '#c9c6b8', 1.1) + shape('M73 30C79 29 82 35 79 39C83 42 80 48 75 46Z', '#fbfbf6', '#c9c6b8', 1.1)
    + shape('M45 42C42 62 48 88 57 106C59 102 61 102 63 106C72 88 78 62 75 42C70 50 66 52 60 52C54 52 50 50 45 42Z', '#fbfbf6', '#c9c6b8', 1.1)
    + line('M53 62Q60 68 67 62M55 74Q60 80 65 74M57 86Q60 91 63 86', '#dcd9cc', 1)
    + limb('M57 32Q52 30 47 34Q45 37 46 40M63 32Q68 30 73 34Q75 37 74 40', '#fbfbf6', '#c9c6b8', 2.4)
    + shut(53, 37.5) + shut(67, 37.5) + `<circle cx="60" cy="42.5" r="2.2" fill="#eab48a"/>` + blush(49, 43) + blush(71, 43)
    + line('M57 50Q60 52 63 50', '#9c6b45') + limb('M60 47C56 45.5 51 47 48 52M60 47C64 45.5 69 47 72 52', '#fbfbf6', '#c9c6b8', 3)
    + shape('M0 130V110C7 102 17 103 22 109C27 100 41 100 46 107C52 99 66 99 71 107C77 100 90 101 95 108C101 102 113 103 120 109V130Z', 'url(#bt-mist)', '#a9c9cf', 1.1)
    + line('M6 118H26M40 122H70M86 117H112', '#fff', 1.6));
  // Thủy Tinh (dense): the young water god, wave crown, pushing a flood wave that carries a log and a rock; a carp leaps.
  const THUY_TINH = godSvg(rad('ty-glow', '#e8fbff', '#7fdcff') + lin('ty-robe', '#f2fbff', '#79bfe8') + lin('ty-wave', '#a6ecff', '#1f78c0') + lin('ty-deep', '#46aee6', '#12528f') + lin('ty-crown', '#e6fbff', '#4fb4e8'),
    aura('ty-glow')
    + shape('M0 110V58C0 32 18 16 38 18C50 19 57 28 53 37C49 44 40 41 42 34C35 36 33 47 40 55C30 68 27 88 31 110Z', 'url(#ty-wave)', '#0f4f8a', 1.3)
    + line('M3 50C8 31 22 21 38 21C48 22 54 29 51 35', '#fff', 2.6) + line('M8 70C10 64 14 60 18 58M12 90C14 84 18 80 22 78', '#d8f6ff', 1.6)
    + `<g transform="rotate(-28 22 26)"><rect x="9" y="22" width="26" height="8" rx="4" fill="#a86a32" stroke="#5e3a18"/><ellipse cx="33" cy="26" rx="2.4" ry="4" fill="#e0b070" stroke="#5e3a18" stroke-width=".8"/></g>`
    + shape('M16 48C15 42 21 39 26 41C31 42 32 49 28 52C23 54 17 53 16 48Z', '#a3abb5', '#4d5560', 1) + `<circle cx="46" cy="13" r="1.8" fill="#fff"/><circle cx="53" cy="19" r="1.3" fill="#fff"/>`
    + `<path d="M88 104Q94 80 102 68" ${TRAIL}/>`
    + `<g transform="translate(106 60) rotate(-60)">${shape('M-9 0C-4 -6 6 -6 10 0C6 6 -4 6 -9 0Z', '#ffb347', '#b5641a', 1)}${shape('M-8 0L-15 -5L-13 0L-15 5Z', '#ff8a3d', '#b5641a', .9)}<circle cx="5" cy="-1.4" r="1.2" fill="#2b1d14"/></g>`
    + shape('M46 112C48 88 57 68 72 66C87 68 96 88 98 112Z', 'url(#ty-robe)', '#2a6a9a', 1.4) + line('M64 67L72 80L80 67', '#3a8fd0', 2.2)
    + limb('M61 75C53 66 47 58 44 50', '#dff2ff', '#2a6a9a') + hand(43, 48) + limb('M84 76C90 81 93 86 95 91', '#dff2ff', '#2a6a9a') + hand(95, 92)
    + shape('M57 40C55 52 58 60 62 64L66 54Z', '#22303f', '#0f1620', 1) + shape('M87 40C89 52 86 60 82 64L78 54Z', '#22303f', '#0f1620', 1)
    + head(72, 42, 15) + shape('M57 41C56 28 63 24 72 24C81 24 88 28 87 41C84 34 78 31 72 32C66 31 60 34 57 41Z', '#22303f', '#0f1620', 1)
    + shape('M57 30C55 22 60 16 64 21C63 13 70 9 73 16C75 10 83 11 82 19C86 16 89 23 87 30Z', 'url(#ty-crown)', '#1f6aa8', 1.1)
    + line('M61 23Q61 20 63.5 20.5M70 16Q71 13 73 14M79 18Q80 15.5 82 16.5', '#fff') + `<circle cx="72" cy="27" r="2.2" fill="#f6f3ff" stroke="#6b8fc4" stroke-width=".8"/>`
    + line('M63 39.5Q66 38 69 39.5M75 39.5Q78 38 81 39.5', '#22303f', 1.4) + eye(66.5, 44) + eye(77.5, 44) + blush(63.5, 49) + blush(80.5, 49) + line('M69 50Q72 52.5 75 50', '#9c6b45')
    + shape('M0 106C8 94 20 94 26 103C32 92 46 92 52 103C58 92 72 92 78 103C84 92 98 92 104 103C108 97 116 96 120 100V130H0Z', 'url(#ty-deep)', '#0d3f70')
    + line('M6 100C10 95 16 95 20 99M32 98C36 93 42 93 46 97M58 98C62 93 68 93 72 97M84 98C88 93 94 93 98 97', '#f2ffff', 2.2)
    + `<path d="M0 118Q15 112 30 118T60 118T90 118T120 118V130H0Z" fill="#12528f"/>`);
  // Chú Cuội (games): the village boy with his tuft of hair under the banyan, a star lantern up, the full moon behind.
  const CHU_CUOI = godSvg('<radialGradient id="cc-moon" cx=".42" cy=".4"><stop offset="0" stop-color="#fffdf0"/><stop offset=".75" stop-color="#ffeaa0"/><stop offset="1" stop-color="#f6d070"/></radialGradient>'
    + rad('cc-glow', '#fff6c4', '#ffe9a0') + lin('cc-tree', '#62b45e', '#2c6a3a') + lin('cc-shirt', '#b97a45', '#7a4a24') + lin('cc-grass', '#3c7a4c', '#173f30') + rad('cc-lamp', '#fff6a0', '#ffb030'),
    aura('cc-glow', 48, 56) + `<circle cx="60" cy="48" r="42" fill="url(#cc-moon)"/>`
    + `<g fill="#f0cf78" opacity=".45"><circle cx="44" cy="28" r="5"/><circle cx="86" cy="58" r="6"/><circle cx="72" cy="20" r="3"/></g>` + twinkle(8, 14, 3) + twinkle(112, 70, 2.6) + twinkle(14, 84, 2.2)
    + shape('M16 110C19 96 19 78 21 62H29C29 78 31 96 36 110Z', '#8a5a32', '#4e3018', 1.1) + line('M12 60V80M18 62V88M32 62V84M38 60V74', '#6b4426', 1)
    + shape('M3 60C-1 48 8 39 17 42C19 30 35 28 40 37C48 35 53 45 47 51C51 59 43 66 35 62C29 68 15 68 10 63C6 65 2 63 3 60Z', 'url(#cc-tree)', '#1f4a2a') + line('M10 50Q14 46 19 47M27 39Q31 36 36 38', '#9fdc8a', 1.4)
    + shape('M54 112C55 94 61 82 72 80C83 82 89 94 90 112Z', 'url(#cc-shirt)', '#4e2e14', 1.3) + `<circle cx="72" cy="92" r="1.3" fill="#f3e3c0"/><circle cx="72" cy="100" r="1.3" fill="#f3e3c0"/>`
    + limb('M62 86C58 92 56 98 57 103', '#a8693a', '#4e2e14', 7.5) + hand(57, 104, 4.5)
    + `<circle cx="100" cy="24" r="17" fill="url(#cc-lamp)"/>` + line('M95 74L100 33', '#8a5a32', 2.2)
    + shape('M100 11L103.2 19.6L112.4 20L105.2 25.7L107.6 34.5L100 29.5L92.4 34.5L94.8 25.7L87.6 20L96.8 19.6Z', '#ff5a3c', '#a8261a', 1.1)
    + `<circle cx="100" cy="24" r="3.6" fill="#ffe14d"/>` + line('M92.4 34.5L90.5 40M107.6 34.5L109.5 40', '#ff5a3c', 1.2)
    + limb('M82 86C90 84 94 80 95 75', '#a8693a', '#4e2e14', 7.5) + hand(95, 74, 4.5)
    + `<circle cx="55" cy="61" r="3.4" fill="#f4cfa6" stroke="#9c6b45"/><circle cx="89" cy="61" r="3.4" fill="#f4cfa6" stroke="#9c6b45"/>` + head(72, 60, 17)
    + shape('M68 44C64 38 69 34 73 38C75 33 82 36 78 43Z', '#2b1d14', '#120c08', 1) + eye(66, 60) + eye(78, 60) + blush(62.5, 65.5) + blush(81.5, 65.5)
    + shape('M67 66Q72 72 77 66Z', '#c0473a', '#7a3a24', 1)
    + shape('M0 112C20 106 40 110 60 108C80 106 100 110 120 106V130H0Z', 'url(#cc-grass)', '#0f2e22', 1.1)
    + line('M8 110L6 104M12 110L14 103M46 109L44 103M50 109L52 102M100 108L98 102M106 108L108 101', '#5fae5a', 1.4) + `<circle cx="40" cy="98" r="1.4" fill="#fff6a0"/><circle cx="112" cy="96" r="1.2" fill="#fff6a0"/>`);
  // Tề Thiên Đại Thánh (reverse): the monkey king tilted on his cloud, winking, staff across, a hand over his brow;
  // flip arrows around him (the ranking turns over).
  const TE_THIEN = godSvg(rad('wk-glow', '#fff1d6', '#ffb35a') + lin('wk-fur', '#cf9050', '#8a5426') + lin('wk-armor', '#ef5a40', '#a3201c') + lin('wk-cloud', '#ffffff', '#ffd9e8'),
    aura('wk-glow')
    + line('M90 14A44 44 0 0 1 112 46M18 112A44 44 0 0 1 8 74', '#fff', 1.8) + line('M106 44L112 47L114 40M14 76L8 73L5 80', '#fff', 1.8)
    + shape('M0 130V110C6 104 14 104 18 110C22 102 34 102 38 109C44 103 54 104 56 110C62 104 72 104 76 110C82 103 94 103 98 110C104 105 114 105 120 110V130Z', 'url(#wk-cloud)', '#d98aa8', 1.1)
    + `<g transform="rotate(-22 60 72)">`
    + shape('M28 100C21 100 20 91 27 89C27 81 38 79 42 85C46 77 58 77 62 85C66 79 78 79 80 87C88 85 93 94 86 98C84 104 33 104 28 100Z', 'url(#wk-cloud)', '#d98aa8')
    + line('M34 93Q38 89 42 93Q40 96 38 94M66 91Q70 87 74 91Q72 94 70 92', '#e7a3bd')
    + limb('M70 92C88 96 98 84 92 76C88 71 82 76 86 80', '#b5753e', '#5e3416', 3.4)
    + shape('M44 92C40 94 38 99 42 101H54C56 98 54 94 50 92Z', '#3a2a22', '#1a120e', 1) + shape('M76 92C80 94 82 99 78 101H66C64 98 66 94 70 92Z', '#3a2a22', '#1a120e', 1)
    + shape('M45 94C44 80 50 70 60 68C70 70 76 80 75 94Z', 'url(#wk-armor)', '#7a1410', 1.3) + line('M50 78Q55 81 60 78Q65 81 70 78M49 85Q54.5 88 60 85Q65.5 88 71 85', '#ffd24a', 1.3) + line('M46 92H74', '#ffd24a', 3)
    + line('M10 82H110', '#8a5a0e', 5.4) + line('M10 82H110', '#ffd24a', 3.6) + `<rect x="7" y="78.5" width="9" height="7" rx="2" fill="#e8463a" stroke="#8a1e14" stroke-width=".9"/><rect x="104" y="78.5" width="9" height="7" rx="2" fill="#e8463a" stroke="#8a1e14" stroke-width=".9"/>`
    + limb('M49 74C45 76 42 79 41 82', '#b5753e', '#5e3416', 7) + `<circle cx="41" cy="82" r="4.6" fill="#f6d1a8" stroke="#8a5426"/>`
    + line('M54 33C48 18 38 10 26 10M66 33C72 18 82 10 94 10', '#e8463a', 2)
    + `<circle cx="43" cy="48" r="5.5" fill="#f6d1a8" stroke="#8a5426" stroke-width="1.1"/><circle cx="77" cy="48" r="5.5" fill="#f6d1a8" stroke="#8a5426" stroke-width="1.1"/>`
    + `<circle cx="60" cy="46" r="16" fill="url(#wk-fur)" stroke="#5e3416" stroke-width="1.2"/>` + shape('M55 31L58 25L60 30L63 25L65 31Z', '#b5753e', '#5e3416', 1)
    + shape('M60 62C49 62 45 55 46 48C47 42 53 40 57 44Q60 46 63 44C67 40 73 42 74 48C75 55 71 62 60 62Z', '#f6d1a8', '#a8703e', 1)
    + line('M44 40Q60 34 76 40', '#8a5a0e', 4.6) + line('M44 40Q60 34 76 40', '#ffd24a', 3)
    + line('M51 50Q54 47.5 57 50', '#3b2a1e', 1.6) + eye(66, 49.5) + `<circle cx="58.6" cy="52" r=".7" fill="#7a3a24"/><circle cx="61.4" cy="52" r=".7" fill="#7a3a24"/>`
    + shape('M53 54.5Q60 61 67 54.5Z', '#c0473a', '#7a3a24', 1) + `<path d="M58 57.6Q60 56.4 62 57.6Q60 59.6 58 57.6Z" fill="#ff8a8a"/>`
    + limb('M71 74C78 68 80 56 76 44', '#b5753e', '#5e3416', 7) + `<ellipse cx="71" cy="40" rx="7" ry="3.4" fill="#f6d1a8" stroke="#8a5426" transform="rotate(-12 71 40)"/></g>`);
  // Thần Tài (points2): the jolly god of wealth, red robe, winged official hat, a gold ingot, coins around and below.
  const THAN_TAI = godSvg(rad('tn-glow', '#fff6c4', '#ffcf4a') + lin('tn-robe', '#ef4a3c', '#a81e1e') + lin('tn-gold', '#ffe680', '#d99a1e') + lin('tn-hat', '#3d3d50', '#14141e'),
    aura('tn-glow') + coin(14, 40) + coin(106, 44, 5) + coin(10, 76, 4.5) + coin(110, 80, 4.5) + twinkle(24, 58, 2.6) + twinkle(98, 60, 2.6)
    + shape('M26 112C25 86 38 66 60 64C82 66 95 86 94 112Z', 'url(#tn-robe)', '#6e1010', 1.4) + line('M50 65L60 79L70 65', '#ffd24a', 3)
    + line('M30 100Q60 108 90 100', '#ffd24a', 3.6) + `<circle cx="60" cy="104" r="2.6" fill="#4fd1a5" stroke="#1f7d62" stroke-width=".7"/>`
    + limb('M39 74C33 82 36 88 46 88', '#d43a2e', '#6e1010', 10) + limb('M81 74C87 82 84 88 74 88', '#d43a2e', '#6e1010', 10)
    + shape('M53 82C53 72 67 72 67 82Z', 'url(#tn-gold)', '#9a6410', 1.1)
    + shape('M40 82C42 92 50 96 60 96C70 96 78 92 80 82C74 85 68 84 64 81C61 79 59 79 56 81C52 84 46 85 40 82Z', 'url(#tn-gold)', '#9a6410') + line('M45 87Q52 91 60 91', '#fff8d0', 1.4)
    + hand(44, 88) + hand(76, 88) + twinkle(84, 74, 3)
    + line('M45 27L22 21M75 27L98 21', '#14141e', 2)
    + `<ellipse cx="17" cy="20" rx="7.5" ry="4.4" transform="rotate(-10 17 20)" fill="url(#tn-hat)" stroke="#d9a62a"/><ellipse cx="103" cy="20" rx="7.5" ry="4.4" transform="rotate(10 103 20)" fill="url(#tn-hat)" stroke="#d9a62a"/>`
    + head(60, 41, 17) + shape('M49 20C49 9 71 9 71 20Z', 'url(#tn-hat)', '#0a0a10', 1.1) + shape('M43 34C42 21 50 16 60 16C70 16 78 21 77 34Z', 'url(#tn-hat)', '#0a0a10')
    + line('M43 32H77', '#ffd24a', 3) + `<circle cx="60" cy="31.5" r="2.6" fill="#e8463a" stroke="#8a1e14" stroke-width=".7"/>`
    + shut(53, 41) + shut(67, 41) + blush(48.5, 47, 3.2) + blush(71.5, 47, 3.2)
    + line('M60 49.5C56 47.5 52 49 49.5 47M60 49.5C64 47.5 68 49 70.5 47', '#1e1a1a', 1.6) + shape('M56 51Q60 56 64 51Z', '#c0473a', '#7a3a24', .9) + shape('M58.5 57Q60 62 61.5 57Z', '#1e1a1a', '#1e1a1a', .8)
    + shape('M0 130V114C8 108 16 110 24 106C36 101 48 105 60 103C72 101 84 105 96 103C106 104 114 109 120 112V130Z', 'url(#tn-gold)', '#9a6410')
    + [[10, 116], [24, 111], [40, 108], [56, 107], [72, 107], [88, 108], [104, 110], [18, 122], [34, 119], [50, 118], [66, 118], [82, 119], [98, 120], [112, 118]]
      .reduce((g, [x, y]) => `${g}<ellipse cx="${x}" cy="${y}" rx="6" ry="2.4"/>`, '<g fill="#ffe680" stroke="#b8801a" stroke-width=".9">') + '</g>' + coin(30, 103, 5) + coin(92, 102, 5));
  // Thánh Gióng (duel2): the boy hero in iron armour and helmet, the burning bamboo raised, flames at his feet.
  const THANH_GIONG = godSvg(rad('tg-glow', '#fff0c4', '#ff8a3a') + lin('tg-iron', '#aab4c4', '#4a5262') + lin('tg-fire', '#ff5a1a', '#ffd84d') + lin('tg-ground', '#5a3020', '#24140e'),
    aura('tg-glow')
    + limb('M84 112L16 24', '#86c454', '#3f6b28', 3.8) + line('M69.4 98L74.2 94.4M57.2 82.2L62 78.6M44.9 66.3L49.7 62.7M32.7 50.5L37.5 46.9M20.5 34.7L25.3 31.1', '#3f6b28', 1.4)
    + shape('M14 2C22 10 28 16 24 28C22 34 12 36 8 30C2 24 6 14 10 10C10 16 13 18 14 14C15 10 14 6 14 2Z', 'url(#tg-fire)', '#c43a10', 1)
    + `<path d="M15 14C19 18 21 22 19 28C17 31 12 31 11 28C9 24 12 20 13 18C13 21 15 21 15 18Z" fill="#ffe680"/><g fill="#ffd84d"><circle cx="29" cy="11" r="1.4"/><circle cx="5" cy="40" r="1.2"/><circle cx="33" cy="24" r="1"/></g>`
    + shape('M32 112C32 86 42 66 60 64C78 66 88 86 88 112Z', 'url(#tg-iron)', '#2a303a', 1.4) + line('M37 86Q60 92 83 86M35 100Q60 106 85 100', '#3a414d')
    + line('M36 93Q60 99 84 93', '#d8322a', 3.2) + `<circle cx="60" cy="77" r="6" fill="#d6dde8" stroke="#3a414d" stroke-width="1.1"/><circle cx="58" cy="75" r="1.8" fill="#fff"/>`
    + shape('M34 78C34 70 40 66 48 68C48 74 42 78 34 78Z', 'url(#tg-iron)', '#2a303a', 1) + shape('M86 78C86 70 80 66 72 68C72 74 78 78 86 78Z', 'url(#tg-iron)', '#2a303a', 1)
    + limb('M44 72C37 64 33 54 32 46', '#7c8697', '#2a303a') + hand(31.5, 44) + limb('M76 72C84 78 87 86 85 93', '#7c8697', '#2a303a') + hand(85, 94)
    + head(60, 42, 15) + shape('M44 38C42 44 43 50 46 52L48 40Z', 'url(#tg-iron)', '#2a303a', 1) + shape('M76 38C78 44 77 50 74 52L72 40Z', 'url(#tg-iron)', '#2a303a', 1)
    + shape('M44 40C43 25 51 20 60 20C69 20 77 25 76 40Z', 'url(#tg-iron)', '#2a303a') + line('M43 38.5H77', '#3a414d', 3)
    + line('M60 20V14', '#3a414d', 2) + shape('M60 14C57 8 61 2 68 1C64 6 66 10 71 10C65 13 63 15 60 14Z', '#e8463a', '#8a1e14', 1)
    + line('M50 41.5L56.5 43.5M70 41.5L63.5 43.5', '#2b1d14', 1.9) + eye(53.5, 46.5) + eye(66.5, 46.5) + blush(50.5, 51) + blush(69.5, 51) + line('M56.5 52.5Q60 54 63.5 52.5', '#9c6b45', 1.4)
    + shape('M0 112C20 107 40 111 60 109C80 107 100 111 120 108V130H0Z', 'url(#tg-ground)', '#1a0e08', 1.1)
    + flame(7, 16) + flame(21, 11) + flame(38, 9, 118) + flame(82, 9, 118) + flame(99, 12) + flame(113, 17)
    + `<g fill="#ffb347"><circle cx="14" cy="96" r="1.2"/><circle cx="106" cy="92" r="1.4"/><circle cx="60" cy="122" r="1"/></g>`);
  // Ngọc Hoàng (noskill): the Jade Emperor in imperial yellow, flat crown with bead strings, black beard, a sealed decree.
  const BEADS = 'M32 18V36M38 18V38M44 18V34M76 18V34M82 18V38M88 18V36';
  const NGOC_HOANG = godSvg(rad('nh-glow', '#fffbe0', '#ffd84a') + lin('nh-robe', '#ffe066', '#e2a21e') + lin('nh-cloud', '#fff6cc', '#e9b84a'),
    aura('nh-glow')
    + shape('M28 112C30 84 40 64 60 62C80 64 90 84 92 112Z', 'url(#nh-robe)', '#9a6a10', 1.4) + line('M50 63L60 77L70 63', '#c8322a', 3) + line('M60 77V112', '#c8322a', 2)
    + limb('M43 70C33 76 28 84 28 92', '#f2c040', '#9a6a10', 10) + limb('M77 70C87 76 92 84 92 92', '#f2c040', '#9a6a10', 10)
    + shape('M30 83H90V101H30Z', '#fff7e0', '#c8a86a', 1) + line('M37 88H70M37 92H66M37 96H62', '#d8c08a')
    + `<rect x="74" y="88" width="9" height="9" rx="1.2" fill="#d8322a" stroke="#8a1e14" stroke-width=".8"/>` + '<circle cx="78.5" cy="92.5" r="2.2" fill="none" stroke="#ffd8c8" stroke-width=".8"/>'
    + `<rect x="25" y="80" width="7" height="24" rx="3.5" fill="#a83a22" stroke="#5e1a0e"/><rect x="88" y="80" width="7" height="24" rx="3.5" fill="#a83a22" stroke="#5e1a0e"/>`
    + hand(28.5, 92) + hand(91.5, 92)
    + head(60, 38) + shape('M44 36C44 28 50 24 60 24C70 24 76 28 76 36C72 32 66 31 60 31C54 31 48 32 44 36Z', '#1e1a1a', '#0a0808', 1)
    + shape('M47 30C47 22 52 18 60 18C68 18 73 22 73 30Z', '#ffd24a', '#9a6a10', 1.1) + line('M46 29.5H74', '#c8322a', 2.4)
    + line(BEADS, '#b37a12', .6) + `<path d="${BEADS}" fill="none" stroke="#e8463a" stroke-width="2.6" stroke-dasharray="0 4" stroke-linecap="round"/><path d="${BEADS}" fill="none" stroke="#4fd1a5" stroke-width="2.6" stroke-dasharray="0 8" stroke-dashoffset="-4" stroke-linecap="round"/>`
    + shape('M27 11H93L89 17H31Z', '#1e1a1a', '#d9a62a', 1.1) + `<circle cx="60" cy="24.5" r="2" fill="#4fd1a5" stroke="#1f7d62" stroke-width=".6"/>`
    + line('M49 35.5Q53 34 57 35.5M63 35.5Q67 34 71 35.5', '#1e1a1a', 1.6) + eye(53.5, 40) + eye(66.5, 40) + blush(50, 45) + blush(70, 45)
    + shape('M60 46.5C56 45 51 46.5 48.5 50C52 48.5 56 48.5 60 48.5C64 48.5 68 48.5 71.5 50C69 46.5 64 45 60 46.5Z', '#1e1a1a', '#1e1a1a', .6)
    + shape('M55 51C55 58 57.5 64 60 68C62.5 64 65 58 65 51C63 52.5 57 52.5 55 51Z', '#1e1a1a', '#1e1a1a', .6)
    + shape('M0 130V110C6 103 16 103 20 109C25 100 38 100 42 107C48 99 60 99 64 106C69 99 82 100 86 107C92 101 104 101 108 108C112 104 118 105 120 107V130Z', 'url(#nh-cloud)', '#b8801a')
    + line('M12 112Q16 107 20 111Q18 114 16 112M50 108Q54 103 58 107Q56 110 54 108M92 110Q96 105 100 109Q98 112 96 110', '#fff8d8', 1.4));
  // Sơn Tinh (thriller): the mountain god, crown of peaks, lifting a mossy boulder overhead, rocky peaks below.
  const SON_TINH = godSvg(rad('st-glow', '#f2ffd8', '#a6dc6a') + lin('st-armor', '#72b056', '#2f6a34') + lin('st-rock', '#bdb09c', '#6f6252') + lin('st-mtn', '#86a674', '#3d5a3a') + lin('st-peak', '#a8d07a', '#4f7a3a'),
    aura('st-glow', 56)
    + shape('M32 112C32 90 42 74 60 72C78 74 88 90 88 112Z', 'url(#st-armor)', '#1f4a24', 1.4)
    + line('M44 88Q48 92 52 88Q56 92 60 88Q64 92 68 88Q72 92 76 88', '#a8d07a') + line('M35 99Q60 105 85 99', '#7a4a24', 4)
    + `<rect x="56" y="98" width="8" height="6" rx="1.5" fill="#d9a62a" stroke="#7a5212"/>`
    + limb('M44 80C37 66 35 48 36 34', '#5c9a46', '#1f4a24') + limb('M76 80C83 66 85 48 84 34', '#5c9a46', '#1f4a24')
    + shape('M34 84C34 76 40 72 48 74C48 80 42 84 34 84Z', '#8a5a32', '#4e3018', 1) + shape('M86 84C86 76 80 72 72 74C72 80 78 84 86 84Z', '#8a5a32', '#4e3018', 1)
    + shape('M28 22C25 11 37 3 52 4C64 1 82 4 90 11C97 18 93 28 82 30C68 33 45 33 34 30C30 28 28 25 28 22Z', 'url(#st-rock)', '#4a3f33', 1.4)
    + line('M50 7L54 15L50 21M74 9L70 17L74 23M38 19L44 23', '#5a4d3e') + shape('M34 12C38 7 46 6 49 10C45 13 39 14 34 12Z', '#7fb85a', '#3f6b28', .8) + line('M58 7Q68 6 76 9', '#e8e0d0', 1.6)
    + hand(36, 30) + hand(84, 30)
    + head(60, 58, 15) + shape('M45 56C44 46 51 42 60 42C69 42 76 46 75 56C72 50 66 49 60 49C54 49 48 50 45 56Z', '#2b1d14', '#120c08', 1)
    + shape('M45 50L50 38L54 44L60 33L66 44L70 38L75 50Z', 'url(#st-peak)', '#2f5a2a', 1.1) + `<path d="M57.8 37L60 33L62.2 37L60 36ZM48.6 41.5L50 38L51.4 41.5ZM68.6 41.5L70 38L71.4 41.5Z" fill="#fff"/>` + line('M45 50H75', '#7a4a24', 2.6)
    + line('M50 54Q53.5 52 57 54M63 54Q66.5 52 70 54', '#2b1d14', 1.8) + eye(53.5, 58.5) + eye(66.5, 58.5) + blush(50, 63.5) + blush(70, 63.5) + shape('M55 64Q60 69 65 64Z', '#fff', '#7a3a24', 1)
    + shape('M0 130V108L10 100L20 106L34 92L48 106L58 100L68 108L84 94L98 106L108 99L120 106V130Z', 'url(#st-mtn)', '#2a4426')
    + `<path d="M30 96L34 92L38 96L35 95ZM80 98L84 94L88 98L85 97Z" fill="#f4fbff"/><g fill="#8a8072" stroke="#4a3f33" stroke-width=".8"><ellipse cx="22" cy="120" rx="5" ry="3"/><ellipse cx="94" cy="122" rx="6" ry="3.4"/><ellipse cx="60" cy="118" rx="3.6" ry="2.4"/></g>`);
  // Thần Gió (wind): the cheerful wind god puffing a gust from round cheeks, a wind bag over his shoulder, his scarf
  // streaming, leaves flying, clouds below.
  const LEAF = 'M0 -4.5C3 -2.5 3 2.5 0 4.5C-3 2.5 -3 -2.5 0 -4.5ZM0 -3V3';
  const THAN_GIO = godSvg(rad('wg-glow', '#f2fbff', '#9fd8ff') + lin('wg-robe', '#ffffff', '#b4dcf4') + lin('wg-scarf', '#e6f7ff', '#5fb0e4') + lin('wg-bag', '#f8e6b8', '#c9965a') + lin('wg-cloud', '#ffffff', '#b8dcf2'),
    aura('wg-glow')
    + shape('M72 62C82 58 92 66 102 62C107 60 111 58 116 60C112 66 106 70 99 70C90 71 82 68 74 68Z', 'url(#wg-scarf)', '#3a7aa8', 1)
    + shape('M72 70C80 76 88 82 98 81C104 80 108 78 113 80C109 86 101 89 94 88C84 87 76 82 70 76Z', 'url(#wg-scarf)', '#3a7aa8', 1)
    + `<circle cx="98" cy="40" r="15" fill="url(#wg-bag)" stroke="#8a6a3a" stroke-width="1.2"/><ellipse cx="92" cy="32" rx="4" ry="2.2" fill="#fff" opacity=".55" transform="rotate(-35 92 32)"/>`
    + line('M98 36C103 35 105 42 100 44C96 46 93 42 96 40', '#a8783a', 1.3) + shape('M83 50C86 52.5 89 52.5 92 50L90 57H86Z', 'url(#wg-bag)', '#8a6a3a', 1) + line('M84.5 53.5H90.5', '#d8322a', 2)
    + shape('M30 112C32 88 42 68 62 66C80 68 90 88 92 112Z', 'url(#wg-robe)', '#3a7aa8', 1.4) + line('M54 67L62 80L70 67', '#5fb0e4', 2.4) + line('M34 98Q62 105 90 98', '#5fb0e4', 3.4)
    + limb('M46 76C40 82 40 88 44 92', '#e6f4fc', '#3a7aa8') + hand(45, 92) + limb('M77 74C84 70 86 64 85 59', '#e6f4fc', '#3a7aa8') + hand(86, 56)
    + shape('M48 60Q62 68 76 60L77 66Q62 74 47 66Z', 'url(#wg-scarf)', '#3a7aa8', 1)
    + `<circle cx="64" cy="20" r="5" fill="#2b2b3a" stroke="#14141e"/>` + head(47, 47, 7.5) + head(76, 47, 5) + head(62, 42)
    + shape('M46 40C45 27 53 22 62 22C71 22 79 27 78 40C75 33 69 30 62 31C55 30 49 33 46 40Z', '#2b2b3a', '#14141e', 1) + line('M46.5 33Q62 25 77.5 33', '#5fb0e4', 2.6)
    + line('M50 36.5Q53 34.5 56 36.5M62 36.5Q65 34.5 68 36.5', '#2b2b3a', 1.4) + eye(54, 41) + eye(65, 41) + blush(46, 48, 3.4) + blush(75.5, 48, 2.4)
    + `<ellipse cx="39.5" cy="48" rx="2.4" ry="2.8" fill="#c0473a" stroke="#7a3a24"/>`
    + limb('M36 47C28 45 22 49 15 46C8 43 7 35 13 34C18 33 19 39 15 40', '#fff', '#5f9fd0', 2.4) + limb('M36 51C29 55 20 55 10 60M36 44C32 38 30 32 32 27C33 23 38 23 38 27', '#f2faff', '#5f9fd0', 1.6)
    + [[22, 22, -30, '#8fd16a'], [9, 72, 40, '#ffb347'], [27, 66, -60, '#8fd16a']].map(([x, y, a, c]) => `<path d="${LEAF}" transform="translate(${x} ${y}) rotate(${a}) scale(1.4)" fill="${c}" stroke="#4f7a2a" stroke-width=".7"/>`).join('')
    + shape('M0 130V108C6 101 16 101 21 107C26 98 40 98 45 105C51 97 65 97 70 105C76 98 90 98 95 106C101 100 113 100 120 106V130Z', 'url(#wg-cloud)', '#7fb0d0', 1.1)
    + line('M10 118C14 114 20 116 19 120C18 122 15 121 16 119M54 116C58 112 64 114 63 118C62 120 59 119 60 117M96 118C100 114 106 116 105 120C104 122 101 121 102 119', '#fff', 1.4));
  // Cá Chép vượt Vũ Môn (carp): the golden carp leaping up the falls to the Dragon Gate, whiskers and horn buds already
  // turning dragon; two currents sweep up beside it, rapids churn below.
  const CA_CHEP = godSvg(rad('cp-glow', '#fff6d6', '#ffc861') + lin('cp-fall', '#e6fbff', '#3b9ad4') + lin('cp-body', '#ffe07a', '#f0781e') + lin('cp-fin', '#ffb04a', '#e0402a') + lin('cp-water', '#5cc6e8', '#16609a') + lin('cp-gate', '#ef4a3c', '#9a1e1a'),
    aura('cp-glow', 50)
    + line('M10 98C14 78 12 58 20 40M110 98C106 78 108 58 100 40', '#e6fbff', 2.8) + line('M15 46L20 38L26 43M105 46L100 38L94 43', '#e6fbff', 2.8)
    + `<path d="M26 12H94V104H26Z" fill="url(#cp-fall)"/><path d="M31 16V100M37 22V96M83 22V96M89 16V100" stroke="#fff" stroke-width="1.4" opacity=".7"/>`
    + `<rect x="24" y="9" width="6" height="22" rx="1" fill="url(#cp-gate)" stroke="#6e1010"/><rect x="90" y="9" width="6" height="22" rx="1" fill="url(#cp-gate)" stroke="#6e1010"/>` + line('M27 18H93', '#9a1e1a', 2.6)
    + shape('M14 7Q20 11 26 10Q60 2 94 10Q100 11 106 7L102 14Q60 6 18 14Z', 'url(#cp-gate)', '#6e1010', 1.1) + line('M26 9Q60 1 94 9', '#ffd24a', 1.2) + `<circle cx="60" cy="4" r="2.4" fill="#ffd24a" stroke="#a8701a" stroke-width=".8"/>`
    + shape('M44 58C34 58 26 64 22 74C30 72 36 70 40 72C40 66 42 62 46 62Z', 'url(#cp-fin)', '#a8361a', 1) + shape('M76 58C86 58 94 64 98 74C90 72 84 70 80 72C80 66 78 62 74 62Z', 'url(#cp-fin)', '#a8361a', 1)
    + shape('M62 86C56 93 51 98 49 104C55 102 60 99 63 95C69 99 76 101 84 100C79 94 72 89 66 86Z', 'url(#cp-fin)', '#a8361a', 1.1) + line('M61 91L54 101M65 91L77 98', '#ffd27a', 1)
    + shape('M51 24C49 18 50 14 53 11C54 15 55 19 55.5 23Z', '#fff2b0', '#a8701a', 1) + shape('M69 24C71 18 70 14 67 11C66 15 65 19 64.5 23Z', '#fff2b0', '#a8701a', 1)
    + shape('M60 20C74 20 80 34 79 50C78 64 74 76 70 86C66 90 62 91 58 89C50 78 42 64 42 48C42 32 47 20 60 20Z', 'url(#cp-body)', '#a8461a', 1.4)
    + line('M47 56Q60 62 74 56', '#c85a14', 1.2) + line('M48 64Q51 68 54 64Q57 68 60 64Q63 68 66 64Q69 68 72 64M50 72Q53 76 56 72Q59 76 62 72Q65 76 68 72M54 80Q57 84 60 80Q63 84 66 80', '#d8701e', 1)
    + line('M47 34C46 44 47 54 50 62', '#fff8d8', 2)
    + `<circle cx="51.5" cy="38" r="4.4" fill="#fff" stroke="#a8461a"/><circle cx="68.5" cy="38" r="4.4" fill="#fff" stroke="#a8461a"/>` + eye(52, 38.5) + eye(68, 38.5) + blush(47, 46.5, 3) + blush(73, 46.5, 3)
    + shape('M55.5 46Q60 51.5 64.5 46Z', '#c0473a', '#7a3a24', 1)
    + limb('M55 47C46 51 38 48 34 42C32 38 35 35 38 37', '#ffd24a', '#a8461a', 1.4) + limb('M65 47C74 51 82 48 86 42C88 38 85 35 82 37', '#ffd24a', '#a8461a', 1.4)
    + shape('M0 106C8 98 18 104 26 100C34 96 42 106 50 102C58 98 66 106 74 102C82 98 92 104 100 100C108 96 114 102 120 100V130H0Z', 'url(#cp-water)', '#0f4f80', 1.1)
    + line('M4 104C8 99 14 100 18 103M30 100C36 96 42 98 46 102M76 100C82 96 88 98 92 102M102 99C106 96 112 97 116 100', '#f2ffff', 2.2) + line('M8 114H28M44 118H64M84 114H108M20 124H40M70 124H92', '#bff0ff', 1.6)
    + `<g fill="#f2ffff"><circle cx="42" cy="90" r="2"/><circle cx="90" cy="88" r="1.8"/><circle cx="36" cy="82" r="1.3"/><circle cx="96" cy="80" r="1.2"/></g>` + twinkle(10, 28, 3) + twinkle(110, 28, 2.6));
  // Trạng Quỳnh (trial): the witty scholar of the folk tales, khăn xếp and blue robe, one eyebrow up, a riddle scroll
  // and a brush; a question mark floats up, an ink stone sits on his desk.
  const TRANG_QUYNH = godSvg(rad('tq-glow', '#fff8e6', '#ffd99a') + lin('tq-robe', '#4f78b4', '#233f72') + lin('tq-paper', '#fffaf0', '#ecdcb4') + lin('tq-desk', '#b8834a', '#6e4424') + lin('tq-hat', '#3a3a48', '#121218'),
    aura('tq-glow')
    + shape('M30 112C32 88 42 68 60 66C78 68 88 88 90 112Z', 'url(#tq-robe)', '#14284e', 1.4) + line('M52 67L60 79L68 67', '#f3ead0', 2.6) + line('M34 98Q60 104 86 98', '#9a6232', 3.6)
    + `<rect x="14" y="44" width="26" height="44" fill="url(#tq-paper)" stroke="#a8875a"/><path d="M34 51V82M27 51V77M20 51V80" stroke="#4a3a2a" stroke-width="2" stroke-dasharray="3 2.4"/><rect x="25" y="80" width="5" height="5" fill="#d8322a"/>`
    + `<rect x="11" y="40" width="32" height="5" rx="2.5" fill="#8a5a32" stroke="#4e3018"/><rect x="11" y="87" width="32" height="5" rx="2.5" fill="#8a5a32" stroke="#4e3018"/>`
    + limb('M45 74C40 66 39 56 41 47', '#3f66a0', '#14284e') + hand(41, 43) + limb('M76 74C84 72 88 66 88 60', '#3f66a0', '#14284e')
    + limb('M86 64L94 36', '#d8b070', '#6e4424', 2.4) + shape('M92.4 37C91 32 92.8 28 95.4 26C96.8 30 96.8 34 95.6 38Z', '#1e1a1a', '#1e1a1a', .8) + hand(88, 58)
    + limb('M102 12C102 5 113 5 113 12C113 16.5 107.5 17.5 107.5 22.5', '#ffe680', '#a8701a', 2.6) + `<circle cx="107.5" cy="28" r="2.2" fill="#ffe680" stroke="#a8701a"/>` + twinkle(97, 18, 2.4) + twinkle(18, 28, 2.6)
    + head(60, 43) + shape('M44 40C42 46 43 51 46 53L48 42Z', '#1e1a1a', '#0a0a10', 1) + shape('M76 40C78 46 77 51 74 53L72 42Z', '#1e1a1a', '#0a0a10', 1)
    + shape('M42 37C40 25 49 19 60 19C71 19 80 25 78 37C72 35 66 34 60 34C54 34 48 35 42 37Z', 'url(#tq-hat)', '#0a0a10', 1.1) + line('M43 31.5Q60 25 77 31.5M45 26Q60 20 75 26M54 34.5L60 24L66 34.5', '#5a5a70', 1)
    + line('M49 40Q53 39 57 40.5', '#1e1a1a', 1.6) + line('M63 39Q67 35.5 71 38', '#1e1a1a', 1.6) + eye(53.5, 44.5) + eye(66.5, 44) + blush(49.5, 50) + blush(70.5, 50) + line('M55 51.5Q60 54 66 50', '#9c6b45', 1.4)
    + shape('M0 108H120V130H0Z', 'url(#tq-desk)', '#4e3018', 1.1) + line('M1 109.6H119', '#dcae74', 1.4) + line('M8 118Q30 115 52 118M66 122Q90 119 114 122M20 126H44', '#8a5a32', 1)
    + `<rect x="94" y="101" width="18" height="8" rx="2" fill="#2e2e3a" stroke="#121218"/><ellipse cx="103" cy="103.5" rx="5" ry="1.6" fill="#0a0a10"/>`);
  // Cậu Cóc (toad): the plucky toad who sued Heaven, red scarf, his drum at his side, a fist shaken at the storm cloud;
  // he stands on a lily pad in his pond.
  const CAU_COC = godSvg(rad('co-glow', '#fbffe0', '#c8e88a') + lin('co-skin', '#a8c45a', '#62782e') + lin('co-belly', '#fbf6d0', '#dccf8a') + lin('co-scarf', '#ff5a4a', '#c0281e') + lin('co-cloud', '#9aa0c4', '#4a4f78') + lin('co-pond', '#56bfae', '#1c6670'),
    aura('co-glow', 56)
    + shape('M106 26L100 38H105L101 50L112 34H107L110 26Z', '#ffe14d', '#c78a00', 1) + line('M80 30L78 35M88 31L86 36M96 30L94 35', '#b8d4ff', 1.4)
    + shape('M78 27C73 27 71 20 77 18C77 11 86 8 91 13C94 6 105 7 107 14C114 13 117 22 111 27Z', 'url(#co-cloud)', '#2c3056', 1.1)
    + shape('M0 106C20 102 40 108 60 104C80 100 100 106 120 102V130H0Z', 'url(#co-pond)', '#0f4a50', 1.1)
    + `<ellipse cx="13" cy="116" rx="10" ry="3.2" fill="#5cb84a" stroke="#2c6a2a"/><ellipse cx="108" cy="118" rx="9" ry="3" fill="#5cb84a" stroke="#2c6a2a"/>` + shape('M104 116C100 112 101 107 104 104C107 107 108 112 104 116Z', '#ff9ec0', '#c0507a', 1)
    + `<ellipse cx="60" cy="112" rx="34" ry="6.5" fill="#5cb84a" stroke="#2c6a2a" stroke-width="1.1"/>` + line('M60 112L70 117.8', '#2c6a2a', 1)
    + shape('M38 108C33 88 41 68 60 66C79 68 87 88 82 108Z', 'url(#co-skin)', '#3f5420', 1.4)
    + `<ellipse cx="60" cy="92" rx="16" ry="14" fill="url(#co-belly)" stroke="#b8a860"/>` + line('M50 88Q60 91 70 88M49 95Q60 98 71 95', '#d0c27a', 1)
    + shape('M30 112C30 107 35 106 38 109C40 105 46 105 48 109C49 107 53 108 53 112Z', 'url(#co-skin)', '#3f5420', 1) + shape('M90 112C90 107 85 106 82 109C80 105 74 105 72 109C71 107 67 108 67 112Z', 'url(#co-skin)', '#3f5420', 1)
    + line('M28 88C36 80 44 72 52 67', '#7a4a24', 1.8) + shape('M12 88Q21 84 30 88V99Q21 103 12 99Z', '#d8322a', '#7a1410', 1.1) + `<ellipse cx="21" cy="88" rx="9" ry="3.2" fill="#f6e6c0" stroke="#7a1410"/>` + line('M12 94Q21 97 30 94', '#ffd24a', 1.4)
    + limb('M36 88L21 73', '#d8b070', '#6e4424', 2.2) + `<circle cx="20" cy="72" r="2.6" fill="#e8463a" stroke="#7a1410"/>`
    + limb('M42 78C37 82 36 86 37 88', '#94b450', '#3f5420', 8) + `<circle cx="37" cy="89" r="4.6" fill="#94b450" stroke="#3f5420"/>`
    + limb('M79 78C88 74 92 64 90 52', '#94b450', '#3f5420', 8) + `<circle cx="90" cy="47" r="6" fill="#94b450" stroke="#3f5420" stroke-width="1.2"/>` + line('M87.5 42.5V45.5M90.5 42V45M93 43V46', '#3f5420', .9)
    + `<circle cx="47" cy="39" r="8" fill="#a6c258" stroke="#3f5420" stroke-width="1.2"/><circle cx="73" cy="39" r="8" fill="#a6c258" stroke="#3f5420" stroke-width="1.2"/>`
    + `<ellipse cx="60" cy="51" rx="23" ry="15" fill="url(#co-skin)" stroke="#3f5420" stroke-width="1.2"/><g fill="#56692a" opacity=".55"><circle cx="60" cy="41" r="1.4"/><circle cx="54" cy="44" r="1"/><circle cx="66" cy="44" r="1"/><circle cx="79" cy="84" r="1.4"/><circle cx="41" cy="99" r="1.2"/></g>`
    + `<circle cx="47" cy="39" r="5.6" fill="#fff" stroke="#3f5420"/><circle cx="73" cy="39" r="5.6" fill="#fff" stroke="#3f5420"/>` + eye(48.5, 40) + eye(71.5, 40) + line('M39 30.5L52 33.5M81 30.5L68 33.5', '#3f5420', 2.4)
    + `<circle cx="57" cy="49" r=".9" fill="#3f5420"/><circle cx="63" cy="49" r=".9" fill="#3f5420"/>` + line('M44 56Q60 62 76 56', '#3f5420', 1.6) + blush(41, 55, 3) + blush(79, 55, 3)
    + shape('M40 62Q60 70 80 62L81 68Q60 77 39 68Z', 'url(#co-scarf)', '#7a1410', 1) + `<circle cx="68" cy="71" r="3" fill="#e8463a" stroke="#7a1410"/>` + shape('M66.5 73L62 83L66.5 81L68.5 85L70.5 73Z', '#e8463a', '#7a1410', 1));
  // A wrapped gift box: a lid, a ribbon down the front, a bow on top.
  const gift = (x, y, w, h, fill, edge, tie) => {
    const cx = x + w / 2, s = w / 5, ky = y - 3.5;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.4" fill="${fill}" stroke="${edge}"/><rect x="${x - 1.5}" y="${ky}" width="${w + 3}" height="5" rx="1.4" fill="${fill}" stroke="${edge}"/>`
      + `<rect x="${cx - s / 2}" y="${ky}" width="${s}" height="${h + 3.5}" fill="${tie}"/><g fill="${tie}" stroke="${edge}" stroke-width=".7">`
      + `<ellipse cx="${cx - s}" cy="${ky - s / 2}" rx="${s}" ry="${s / 2}" transform="rotate(-25 ${cx - s} ${ky - s / 2})"/><ellipse cx="${cx + s}" cy="${ky - s / 2}" rx="${s}" ry="${s / 2}" transform="rotate(25 ${cx + s} ${ky - s / 2})"/><circle cx="${cx}" cy="${ky}" r="${s / 2}"/></g>`;
  };
  // Bà Chúa Kho (gift): the Lady of the Storehouse, grey hair under a crimson khăn vấn, red áo dài with a gold collar,
  // holding out a red gift box tied in gold; small gifts and coins on the storehouse floor.
  const BA_CHUA_KHO = godSvg(rad('bk-glow', '#fff6d6', '#ffc861') + lin('bk-robe', '#ef4a3c', '#a01c1c') + lin('bk-khan', '#b8282a', '#5e1010') + lin('bk-gold', '#ffe680', '#d99a1e') + lin('bk-box', '#ff5a4a', '#b0201e') + lin('bk-floor', '#c08a52', '#6e4424'),
    aura('bk-glow') + coin(16, 34, 5, 'bk-gold') + coin(104, 42, 4.5, 'bk-gold') + coin(12, 70, 4, 'bk-gold') + twinkle(28, 52, 2.6) + twinkle(96, 24, 3) + twinkle(108, 70, 2.4)
    + shape('M28 112C30 86 40 66 60 64C80 66 90 86 92 112Z', 'url(#bk-robe)', '#6e1010', 1.4)
    + `<g fill="#ffd24a" opacity=".6"><circle cx="38" cy="102" r="1.8"/><circle cx="46" cy="108" r="1.5"/><circle cx="82" cy="102" r="1.8"/><circle cx="74" cy="108" r="1.5"/><circle cx="60" cy="108" r="1.8"/></g>`
    + line('M66 67Q73 70 79 74', '#ffd24a', 1.8) + `<g fill="#ffd24a"><circle cx="70" cy="68.8" r="1.2"/><circle cx="75" cy="71.4" r="1.2"/></g>`
    + limb('M41 74C35 82 37 90 45 93', '#d8382e', '#6e1010', 10) + limb('M79 74C85 82 83 90 75 93', '#d8382e', '#6e1010', 10)
    + gift(47, 83, 26, 19, 'url(#bk-box)', '#7a1410', 'url(#bk-gold)') + hand(45, 93) + hand(75, 93) + shape('M52 61H68V66Q60 69 52 66Z', 'url(#bk-gold)', '#9a6410', 1)
    + head(60, 42) + shape('M44 38C42 46 43 52 46 54L48 40Z', '#dcd8d0', '#9a968c', 1) + shape('M76 38C78 46 77 52 74 54L72 40Z', '#dcd8d0', '#9a968c', 1)
    + `<g fill="#4fd1a5" stroke="#1f7d62" stroke-width=".7"><circle cx="45.5" cy="55.5" r="1.8"/><circle cx="74.5" cy="55.5" r="1.8"/></g>`
    + shape('M41 37C38 24 48 17 60 17C72 17 82 24 79 37C73 33 67 32 60 32C53 32 47 33 41 37Z', 'url(#bk-khan)', '#3e0808', 1.1)
    + line('M46 23Q58 27 66 33M74 23Q62 27 54 33', '#ffd24a', 1.4) + line('M42 35.4C48 32 54 31 60 31C66 31 72 32 78 35.4', '#ffd24a', 1.6) + line('M50 21Q60 18 70 21', '#e8584a', 1.2)
    + line('M49 37Q53 35.8 57 37M63 37Q67 35.8 71 37', '#a8a49c', 1.6) + shut(53, 42) + shut(67, 42) + line('M47 41.6L45.4 40.6M73 41.6L74.6 40.6', '#c09070', .9)
    + blush(49.5, 47) + blush(70.5, 47) + shape('M56.5 50Q60 53.5 63.5 50Z', '#d8584a', '#9a3a2a', .8)
    + shape('M0 112H120V130H0Z', 'url(#bk-floor)', '#4e3018', 1.1) + line('M1 113.6H119', '#e0b07a', 1.4) + line('M0 121H120M30 112V121M78 112V121M54 121V130M100 121V130', '#8a5a32', 1)
    + gift(5, 101, 15, 11, 'url(#bk-gold)', '#9a6410', '#e8463a') + gift(22, 105, 10, 7, '#ff9ec0', '#b04a6a', '#fff2c4') + gift(99, 99, 16, 13, '#4fb38a', '#1f6a4a', 'url(#bk-gold)')
    + coin(44, 122, 4, 'bk-gold') + coin(86, 124, 4, 'bk-gold') + coin(66, 125, 3.5, 'bk-gold'));
  // Ông Địa (lucky): the jolly earth god, bald head and big bare belly, laughing as he fans himself with a palm-leaf
  // fan; a red lucky tag with an 8 hangs beside him, gold coins in the earth below.
  const ONG_DIA = godSvg(rad('od-glow', '#fff8d6', '#ffd27a') + lin('od-shirt', '#fff3cc', '#e2b45e') + lin('od-belly', '#fbe0bc', '#eab48a') + lin('od-fan', '#f4e6a8', '#c9a050') + lin('od-tag', '#ff5a4a', '#c0281e') + lin('od-gold', '#ffe680', '#d99a1e') + lin('od-earth', '#a8743e', '#5a3a1e'),
    aura('od-glow')
    + line('M20 4V21', '#c0281e', 1) + shape('M12 27L20 20L28 27V54H12Z', 'url(#od-tag)', '#7a1410', 1.1) + `<circle cx="20" cy="26" r="1.6" fill="#fff6d6" stroke="#7a1410" stroke-width=".7"/>`
    + `<g fill="none" stroke="#ffe680" stroke-width="2"><circle cx="20" cy="35.4" r="3.2"/><circle cx="20" cy="44.6" r="4.2"/></g>` + line('M15 51H25', '#ffd24a', 1)
    + `<g fill="#e8463a" stroke="#a8261a" stroke-width=".6"><circle cx="34" cy="14" r="2.4"/><circle cx="8" cy="66" r="2"/><circle cx="112" cy="86" r="2.2"/></g>` + twinkle(36, 28, 2.4) + twinkle(6, 12, 2.2) + twinkle(110, 20, 2.6)
    + shape('M22 112C20 86 36 66 60 64C84 66 100 86 98 112Z', 'url(#od-shirt)', '#8a5a1e', 1.4)
    + shape('M50 65Q60 69 70 65C78 76 82 90 80 104H40C38 90 42 76 50 65Z', 'url(#od-belly)', '#9c6b45', 1.1) + line('M50 77Q54 80 58 77M62 77Q66 80 70 77', '#d89a70', 1)
    + `<ellipse cx="60" cy="96" rx="20" ry="16" fill="url(#od-belly)" stroke="#9c6b45" stroke-width="1.2"/><ellipse cx="52" cy="88" rx="6" ry="3.2" fill="#fff" opacity=".4" transform="rotate(-25 52 88)"/>` + line('M57.5 100Q60 102.5 62.5 100', '#b07a52', 1.3)
    + line('M50 65C42 76 38 92 40 112M70 65C78 76 82 92 80 112', '#d8483a', 3)
    + limb('M38 76C30 84 30 94 36 100', '#f2d690', '#8a5a1e', 10) + hand(37, 101, 5.5)
    + shape('M96 72C87 62 87 44 98 36C109 30 120 40 117 54C115 64 106 70 96 72Z', 'url(#od-fan)', '#8a6a2f', 1.2)
    + line('M96 72L91 50M96 72L98 38M96 72L107 34M96 72L115 46M96 72L114 60', '#a8823a', .9) + line('M92 56C92 48 95 42 100 39', '#fffbe0', 1.6)
    + line('M96 72L91 83', '#8a5a1e', 3.4) + limb('M80 74C85 80 88 82 90 82', '#f2d690', '#8a5a1e', 10) + hand(91, 81)
    + `<ellipse cx="42" cy="47" rx="5" ry="7" fill="#f4cfa6" stroke="#9c6b45" stroke-width="1.2"/><ellipse cx="78" cy="47" rx="5" ry="7" fill="#f4cfa6" stroke="#9c6b45" stroke-width="1.2"/>`
    + head(60, 42, 18) + `<ellipse cx="52" cy="30" rx="6" ry="3" fill="#fff" opacity=".5" transform="rotate(-20 52 30)"/>` + line('M55 31Q60 29.5 65 31', '#e0ac84', .9)
    + shape('M43 36C40.5 39 40.5 44 43 47L46 40Z', '#5a4a3a', '#2b1d14', .8) + shape('M77 36C79.5 39 79.5 44 77 47L74 40Z', '#5a4a3a', '#2b1d14', .8)
    + line('M48 36.5Q52.5 33.5 57 35.5M63 35.5Q67.5 33.5 72 36.5', '#5a4a3a', 2) + line('M49 42Q53 38.5 57 42M63 42Q67 38.5 71 42', '#3b2a1e', 1.8)
    + `<circle cx="60" cy="46.5" r="2.6" fill="#eab48a"/>` + blush(47, 48, 3.6) + blush(73, 48, 3.6)
    + shape('M51 50.5Q60 61 69 50.5Q60 53 51 50.5Z', '#c0473a', '#7a3a24', 1) + `<path d="M56 56Q60 54 64 56Q60 59 56 56Z" fill="#ff8a8a"/>`
    + shape('M0 112C20 108 40 112 60 110C80 108 100 112 120 109V130H0Z', 'url(#od-earth)', '#3e2610', 1.1) + line('M10 120Q14 118 18 120M48 124Q52 122 56 124M96 122Q100 120 104 122', '#7a5430', 1.2)
    + line('M106 110V102', '#4f8a32', 1.4) + shape('M106 104C102 100 98 101 97 103C100 105 103 105 106 104Z', '#7cc456', '#3f6b28', .8) + shape('M106 103C109 98 113 98 115 100C112 103 109 104 106 103Z', '#8fd16a', '#3f6b28', .8)
    + coin(28, 119, 4.5, 'od-gold') + coin(76, 121, 4.5, 'od-gold') + coin(58, 125, 3.6, 'od-gold'));
  // Lý Thông (thief): the sly villain of the Thạch Sanh tale in a dark green robe and scholar's cap, side-eye and smirk,
  // rubbing his chin while one hand hides a stolen gold trophy behind his back.
  const LY_THONG = godSvg(rad('ly-glow', '#f8f4dc', '#b8c48a') + lin('ly-robe', '#557a4a', '#223a26') + lin('ly-gold', '#ffe680', '#d99a1e') + lin('ly-hat', '#3a3a48', '#121218') + lin('ly-ground', '#6e5e3e', '#2e2618'),
    aura('ly-glow')
    + `<g transform="rotate(-14 26 78)">` + line('M15 64C8 64 8 73 16 73M37 64C44 64 44 73 36 73', '#c8901e', 2.2)
    + shape('M14 61H38C38 73 33 80 26 80C19 80 14 73 14 61Z', 'url(#ly-gold)', '#9a6410') + `<ellipse cx="26" cy="61" rx="12" ry="2.6" fill="#fff2b0" stroke="#9a6410"/>`
    + shape('M26 64.5L27.4 68.1L31.2 68.3L28.2 70.7L29.2 74.4L26 72.3L22.8 74.4L23.8 70.7L20.8 68.3L24.6 68.1Z', '#fff6c8', '#b8801a', .8) + line('M18 64C18 70 20 74 23 77', '#fff8d8', 1.4)
    + `<rect x="23.5" y="80" width="5" height="8" fill="url(#ly-gold)" stroke="#9a6410"/><rect x="18" y="88" width="16" height="5" rx="1.2" fill="url(#ly-gold)" stroke="#9a6410"/></g>`
    + twinkle(8, 50, 3) + twinkle(42, 48, 2.4) + twinkle(6, 84, 2.2)
    + shape('M74 30C84 32 90 40 92 50L87 49C86 42 82 37 74 35Z', '#2a2a36', '#0a0a10', 1) + shape('M74 34C80 38 83 46 82 54L78 52C78 46 77 42 73 38Z', '#2a2a36', '#0a0a10', 1)
    + shape('M30 112C32 88 42 68 60 66C78 68 88 88 90 112Z', 'url(#ly-robe)', '#14261a', 1.4) + line('M52 67L64 82M68 67L59 75', '#e6d8a6', 2.4) + line('M33 96Q60 102 87 96', '#7a4a24', 3.6)
    + limb('M42 77C38 81 34 84 31 84', '#456a3e', '#14261a', 8) + hand(28.5, 84, 4.5) + limb('M78 75C88 71 86 63 77 61', '#456a3e', '#14261a')
    + head(60, 43) + shape('M44 40C42 46 43 51 46 53L48 42Z', '#1e1a1a', '#0a0a10', 1) + shape('M76 40C78 46 77 51 74 53L72 42Z', '#1e1a1a', '#0a0a10', 1)
    + shape('M43 37L45 21Q60 17 75 21L77 37Q60 33 43 37Z', 'url(#ly-hat)', '#0a0a10', 1.1) + line('M43.8 33.4Q60 29.6 76.2 33.4', '#8a6a3a', 2) + `<rect x="57" y="27.6" width="6" height="3.6" rx="1" fill="#4fd1a5" stroke="#1f7d62" stroke-width=".6"/>`
    + line('M48.5 39L56.5 41.8', '#1e1a1a', 1.8) + line('M63.5 40.5Q67.5 36.5 72 39', '#1e1a1a', 1.8)
    + `<g stroke="#2b1d14" stroke-width=".8"><ellipse cx="53" cy="46" rx="3.4" ry="2.3" fill="#fff"/><ellipse cx="67" cy="46" rx="3.4" ry="2.3" fill="#fff"/></g><g fill="#2b1d14"><circle cx="55" cy="46.5" r="1.5"/><circle cx="69" cy="46.5" r="1.5"/></g>`
    + `<path d="M49 45.8C49.5 42.5 56.5 42.5 57 45.8ZM63 45.8C63.5 42.5 70.5 42.5 71 45.8Z" fill="#f4cfa6"/>` + line('M49 45.8H57M63 45.8H71', '#2b1d14', 1.8)
    + line('M60 50C57 49 54 49.8 52.4 52M60 50C63 49 66 49.4 68 47.8', '#1e1a1a', 1.3) + line('M54.5 53.5Q59.5 55 66 51.5', '#7a4a2a', 1.4)
    + shape('M58 58L60 64.5L62 58Q60 59 58 58Z', '#1e1a1a', '#1e1a1a', .6) + hand(71.5, 60, 4.6)
    + shape('M0 110C18 106 38 110 60 108C82 106 100 110 120 107V130H0Z', 'url(#ly-ground)', '#1e1810', 1.1)
    + `<g fill="#1e1810" opacity=".5"><ellipse cx="86" cy="122" rx="2.8" ry="1.4"/><ellipse cx="96" cy="117" rx="2.8" ry="1.4"/><ellipse cx="106" cy="123" rx="2.8" ry="1.4"/><ellipse cx="116" cy="118" rx="2.8" ry="1.4"/></g>` + line('M10 110L8 104M14 110L16 103M44 108L42 102M48 108L50 101', '#7a8a4a', 1.4));
  // Táo Quân (jar): the Kitchen God in a winged official's hat (mũ cánh chuồn) and red-gold robe, holding a clay jar
  // sealed with red paper; the carp he rides to Heaven leaps from the water beside him.
  const TAO_QUAN = godSvg(rad('tq2-glow', '#fff4d6', '#ffb85a') + lin('tq2-robe', '#e8463a', '#9a1e1a') + lin('tq2-gold', '#ffe680', '#d99a1e') + lin('tq2-hat', '#3d3d50', '#14141e') + lin('tq2-clay', '#e0a06a', '#8a4a24') + lin('tq2-carp', '#ffd27a', '#f0601e') + lin('tq2-water', '#6cc8e0', '#1f6a9a'),
    aura('tq2-glow') + twinkle(32, 16, 2.4) + twinkle(106, 58, 3) + twinkle(100, 86, 2.4)
    + shape('M90 74C90 70 95 68 98 70C100 66 107 66 108 70C112 70 113 75 109 76H92C90 76 89 75 90 74Z', '#fff8ec', '#e0b080', 1)
    + `<path d="M10 108Q6 98 14 89" ${TRAIL}/><g transform="translate(22 68) rotate(-70) scale(1.5)">` + shape('M-8 0L-15 -5L-13 0L-15 5Z', '#ff8a3d', '#a8461a', .7) + shape('M-1 -4.5L2 -8L4.5 -4Z', '#ff8a3d', '#a8461a', .6)
    + shape('M-9 0C-4 -6 6 -6 10 0C6 6 -4 6 -9 0Z', 'url(#tq2-carp)', '#a8461a', .8) + line('M-3 -2Q-1 0 -3 2M1 -2.5Q3 0 1 2.5', '#fff2c4', .5) + '<circle cx="5.5" cy="-1.4" r="1.1" fill="#2b1d14"/>' + line('M9.4 1Q11 3 10.5 5.5', '#a8461a', .6) + '</g>'
    + shape('M28 112C30 86 40 66 60 64C80 66 90 86 92 112Z', 'url(#tq2-robe)', '#6e1010', 1.4) + line('M50 65L60 78L70 65', '#ffd24a', 3)
    + line('M32 100Q60 107 88 100', '#ffd24a', 3.6) + `<g fill="#4fd1a5" stroke="#1f7d62" stroke-width=".7"><rect x="32.5" y="98" width="5" height="4" rx="1"/><rect x="82.5" y="98" width="5" height="4" rx="1"/></g>`
    + limb('M40 74C34 82 36 90 45 94', '#d43a2e', '#6e1010', 10) + limb('M80 74C86 82 84 90 75 94', '#d43a2e', '#6e1010', 10)
    + shape('M52 81C42 84 40 96 45 103C48 107 72 107 75 103C80 96 78 84 68 81Z', 'url(#tq2-clay)', '#5e2e14', 1.3) + `<ellipse cx="51" cy="91" rx="2.6" ry="5" fill="#fff" opacity=".3" transform="rotate(20 51 91)"/>`
    + `<rect x="50" y="77" width="20" height="5" rx="2" fill="#c07a44" stroke="#5e2e14"/>` + shape('M49 77C52 72 68 72 71 77Q60 79 49 77Z', '#f6e6c0', '#a8875a', 1) + line('M49.5 80.5Q60 83 70.5 80.5', '#7a4a24', 1.2)
    + `<rect x="56" y="74" width="8" height="24" fill="#e8463a" stroke="#8a1e14" stroke-width=".8"/>` + line('M58 79H62M60 79V85M58 82H62M57.6 89Q60 87.5 62.4 89M60 89V94', '#ffd24a', 1) + hand(45, 94) + hand(75, 94)
    + line('M46 27L24 31M74 27L96 31', '#14141e', 1.8)
    + `<ellipse cx="17" cy="32" rx="9" ry="3.6" transform="rotate(8 17 32)" fill="url(#tq2-hat)" stroke="#d9a62a"/><ellipse cx="103" cy="32" rx="9" ry="3.6" transform="rotate(-8 103 32)" fill="url(#tq2-hat)" stroke="#d9a62a"/>`
    + head(60, 42) + shape('M50 22C50 10 70 10 70 22Z', 'url(#tq2-hat)', '#0a0a10', 1.1) + `<circle cx="60" cy="12" r="2.2" fill="url(#tq2-gold)" stroke="#9a6410" stroke-width=".7"/>`
    + shape('M43 35C42 22 50 17 60 17C70 17 78 22 77 35Z', 'url(#tq2-hat)', '#0a0a10') + line('M43 33H77', '#ffd24a', 3) + `<circle cx="60" cy="32.5" r="2.4" fill="#4fd1a5" stroke="#1f7d62" stroke-width=".7"/>`
    + line('M49 37.5Q53 36 57 37.5M63 37.5Q67 36 71 37.5', '#1e1a1a', 1.6) + eye(53.5, 42) + eye(66.5, 42) + blush(49.5, 47) + blush(70.5, 47)
    + shape('M60 48C56 46.5 51 47.5 48.5 51C52 49.5 56 49.6 60 49.6C64 49.6 68 49.5 71.5 51C69 47.5 64 46.5 60 48Z', '#1e1a1a', '#1e1a1a', .6) + line('M56.5 51.6Q60 53.6 63.5 51.6', '#9c6b45')
    + shape('M57 54.5C57 59 58.5 62 60 64C61.5 62 63 59 63 54.5Q60 55.6 57 54.5Z', '#1e1a1a', '#1e1a1a', .6)
    + shape('M0 112C10 108 20 112 30 110C40 108 50 112 60 110C70 108 80 112 90 110C100 108 110 112 120 110V130H0Z', 'url(#tq2-water)', '#0f4f80', 1.1)
    + line('M4 113C8 110 14 110 18 113M84 113C88 110 94 110 98 113', '#f2ffff', 2) + line('M20 121H40M58 125H82M96 120H114', '#bff0ff', 1.4) + `<g fill="#f2ffff"><circle cx="6" cy="104" r="1.4"/><circle cx="15" cy="102" r="1.2"/><circle cx="11" cy="98" r="1"/></g>`);
  // chaos-v18 gods. Ông Tơ (Nguyệt Lão): an old man under the moon, a ball of red thread tying a little heart.
  const ONG_TO = godSvg(rad('ot-glow', '#fff6e8', '#ffb3b8') + lin('ot-robe', '#d8434f', '#7a1424') + lin('ot-cloud', '#ffffff', '#e6d8f0'),
    aura('ot-glow')
    + shape('M24 12A14 14 0 1 0 38 32A11 11 0 1 1 24 12Z', '#fff1b0', '#d9b44a', 1) + twinkle(98, 16, 3) + twinkle(106, 38, 2.2) + twinkle(12, 54, 2.4)
    + shape('M30 112C32 86 42 64 60 62C78 64 88 86 90 112Z', 'url(#ot-robe)', '#5a0e1a', 1.4) + line('M33 96Q60 102 87 96', '#f2c94c', 3)
    + limb('M44 74C36 80 30 84 26 84', '#c23a46', '#5a0e1a', 8) + hand(24, 84, 4.6) + limb('M76 74C84 80 90 82 94 82', '#c23a46', '#5a0e1a', 8)
    + line('M24 84C30 102 44 98 50 104C46 96 56 92 60 98C64 92 74 96 70 104C78 100 88 94 95 80', '#e5484d', 1.8)
    + `<circle cx="96" cy="76" r="7.5" fill="#e5484d" stroke="#8a1a22"/>` + line('M90 73Q96 78 102 73M89 78Q96 83 103 78', '#ff9aa0', 1.1) + hand(96, 84, 4.6)
    + head(60, 40) + shape('M44 42C42 60 50 84 60 90C70 84 78 60 76 42C72 50 66 52 60 52C54 52 48 50 44 42Z', '#fbfbf6', '#c9c6b8', 1.1)
    + line('M53 58Q60 66 67 58M55 68Q60 76 65 68', '#dcd9cc', 1.2) + line('M47 33Q52 29 57 33M63 33Q68 29 73 33', '#fbfbf6', 3.2)
    + line('M50 38Q53 40.5 56 38M64 38Q67 40.5 70 38', '#3b2a1e', 1.6) + blush(51, 44) + blush(69, 44)
    + `<circle cx="60" cy="22" r="6.5" fill="#fbfbf6" stroke="#c9c6b8"/>` + line('M53 26Q60 23 67 26', '#e5484d', 2.4)
    + shape('M0 112C10 104 22 106 28 110C34 102 48 104 52 110C60 102 74 104 78 110C86 102 100 104 106 110C112 104 120 106 120 108V130H0Z', 'url(#ot-cloud)', '#c9b8d8', 1));
  // Thạch Sanh: the young woodcutter, axe raised, his bow across his back.
  const THACH_SANH = godSvg(rad('ts-glow', '#fff8dc', '#ffcf6a') + lin('ts-tunic', '#6f9a44', '#2c4a1a') + lin('ts-blade', '#f2f6fa', '#8a98a6') + lin('ts-ground', '#5a7a3a', '#22361a'),
    aura('ts-glow')
    + line('M30 38Q12 70 30 104', '#8a5a1e', 3) + line('M30 38L30 104', '#f2e6c8', .9) + twinkle(14, 30, 2.6) + twinkle(108, 62, 2.4)
    + shape('M30 112C32 88 42 68 60 66C78 68 88 88 90 112Z', 'url(#ts-tunic)', '#1a2e10', 1.4) + line('M40 92H80', '#7a4a24', 4) + line('M52 67L60 80L68 67', '#e8d8a8', 2)
    + limb('M44 76C38 84 36 90 38 96', '#d39a66', '#7a4a24', 8) + hand(38, 98, 4.6)
    + limb('M76 74C86 66 90 56 92 46', '#d39a66', '#7a4a24', 8) + line('M93 56L101 12', '#7a4a1e', 3.4)
    + shape('M97 8C110 6 116 15 113 26C107 21 101 21 98 23Z', 'url(#ts-blade)', '#4a5866', 1.1) + line('M100 11C106 10 110 14 110 19', '#ffffff', 1) + hand(92, 46, 4.8)
    + head(60, 43) + shape('M44 40C44 28 52 25 60 25C68 25 76 28 76 40C72 34 66 32 60 32C54 32 48 34 44 40Z', '#1e1a1a', '#0a0a10', 1)
    + `<circle cx="60" cy="22" r="5.5" fill="#1e1a1a"/>` + line('M45 36Q60 30 75 36', '#c0392b', 2.6)
    + line('M49 39.5L56 41.5M64 41.5L71 39.5', '#1e1a1a', 1.9) + eye(53, 46) + eye(67, 46) + blush(50, 51) + blush(70, 51) + line('M55 53Q60 57 65 53', '#7a4a2a', 1.5)
    + shape('M0 110C18 106 38 110 60 108C82 106 100 110 120 107V130H0Z', 'url(#ts-ground)', '#1a2a10', 1.1) + line('M10 110L8 103M14 110L16 102M104 108L102 101M108 108L110 100', '#9ac45a', 1.4));
  // Từ Thức: the scholar who wandered into the fairy cave, a peach-blossom branch in hand, petals drifting.
  const TU_THUC = godSvg(rad('tt-glow', '#fbf0ff', '#d6a8ff') + lin('tt-robe', '#5a7fe0', '#1e2e6a') + lin('tt-cave', '#a898c8', '#4a3a6a') + lin('tt-mist', '#ffffff', '#e8e0f8'),
    aura('tt-glow')
    + shape('M0 112C4 70 18 48 32 50C44 52 50 72 52 112Z', 'url(#tt-cave)', '#2e2244', 1) + shape('M16 112C18 90 24 80 31 81C38 82 40 96 40 112Z', '#241838', '#241838', .6)
    + twinkle(28, 92, 2.4, '#ffd6f2') + twinkle(108, 22, 2.8) + twinkle(14, 40, 2.2, '#ffd6f2')
    + shape('M40 112C42 88 50 68 66 66C82 68 92 88 94 112Z', 'url(#tt-robe)', '#14204a', 1.4) + line('M66 67L60 112M66 67L72 112', '#f2e6b8', 1.6)
    + limb('M52 76C48 84 48 90 50 96', '#3f63c4', '#14204a', 8) + hand(51, 98, 4.6)
    + limb('M80 76C88 72 92 66 94 60', '#3f63c4', '#14204a', 8) + line('M94 62L108 28', '#6a3a1e', 2) + line('M101 45L110 40M104 36L98 30', '#6a3a1e', 1.4)
    + `<g fill="#ff9ad0" stroke="#c4508a" stroke-width=".7"><circle cx="108" cy="27" r="3.4"/><circle cx="111" cy="40" r="3"/><circle cx="97" cy="29" r="3"/><circle cx="103" cy="50" r="2.8"/></g>` + hand(94, 62, 4.6)
    + head(66, 43) + shape('M49 38C49 29 56 25 66 25C76 25 83 29 83 38C78 35 72 34 66 34C60 34 54 35 49 38Z', '#1e1a2e', '#0a0a10', 1) + line('M50 35.5Q66 29.5 82 35.5', '#4a4a7a', 1.4)
    + shut(59, 46) + shut(73, 46) + blush(56, 51) + blush(76, 51) + line('M61 53Q66 57 71 53', '#7a4a2a', 1.4)
    + `<g fill="#ffb8de" opacity=".9"><ellipse cx="22" cy="30" rx="2.4" ry="1.4" transform="rotate(30 22 30)"/><ellipse cx="88" cy="96" rx="2.4" ry="1.4" transform="rotate(-20 88 96)"/><ellipse cx="48" cy="20" rx="2.2" ry="1.3"/></g>`
    + shape('M0 114C14 108 30 112 44 110C60 106 76 112 92 108C104 106 112 110 120 108V130H0Z', 'url(#tt-mist)', '#d0c4e8', 1));
  const GODS = Object.freeze({ chaos: GOD, runes: KIM_QUY, storm: THIEN_LOI, comeback: ONG_BUT, dense: THUY_TINH, games: CHU_CUOI, reverse: TE_THIEN, points2: THAN_TAI, duel2: THANH_GIONG, noskill: NGOC_HOANG, thriller: SON_TINH, wind: THAN_GIO, carp: CA_CHEP, trial: TRANG_QUYNH, toad: CAU_COC, gift: BA_CHUA_KHO, lucky: ONG_DIA, thief: LY_THONG, jar: TAO_QUAN,
    // chaos-v18: Chú Cuội tells lies under his banyan cloud; Sơn Tinh leads his side against Thủy Tinh's.
    cuoi: CHU_CUOI, sides: SON_TINH, thread: ONG_TO, ogre: THACH_SANH, tuthuc: TU_THUC });
  const api = Object.freeze({ look, html, defs: DEFS, looks: Object.freeze(Object.keys(ART)), pools: POOLS, god: GOD, gods: GODS });
  root.DuckLaneArt = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
