// What a person may say of themself in their profile: age, gender, ethnicity and nationality. All of it is optional and
// for their own eyes. It stays on the device, unless they ask to keep it with their account.
export const AGES = ['u14', '14', '20', '30', '40', '50', '60', '70'] as const;
export const GENDERS = ['f', 'm', 'nb', 'other'] as const;
export const ETHNICITIES = ['east_asian', 'southeast_asian', 'south_asian', 'central_asian', 'middle_eastern', 'black', 'white', 'latino', 'indigenous', 'pacific', 'mixed', 'other'] as const;
/** ISO 3166 codes; the names come from the browser, in the language of the game. */
export const NATIONS = ('AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW').split(' ');

export interface Persona { age?: (typeof AGES)[number]; gender?: (typeof GENDERS)[number]; ethnicity?: (typeof ETHNICITIES)[number]; nation?: string }
const pick = <T extends string>(list: readonly T[], x: unknown) => (typeof x === 'string' && (list as readonly string[]).includes(x) ? (x as T) : undefined);
/** Only what is known here is kept of what comes from outside. */
export function personaOf(x: unknown): Persona | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined;
  const { age, gender, ethnicity, nation } = x as Record<string, unknown>, out: Persona = {};
  const a = pick(AGES, age), g = pick(GENDERS, gender), e = pick(ETHNICITIES, ethnicity), n = pick(NATIONS, nation);
  if (a) out.age = a; if (g) out.gender = g; if (e) out.ethnicity = e; if (n) out.nation = n;
  return out;
}
/** What an account may keep: nothing of a child's. */
export const forAccount = (x: unknown): Persona | undefined => { const p = personaOf(x); return p?.age === 'u14' ? undefined : p; };
