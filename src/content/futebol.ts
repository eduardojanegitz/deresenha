/**
 * Banco do Bingo da Bola e da Grade da Bola: jogadores, clubes e as "casas" (condições).
 *
 * COMO REVISAR / CORRIGIR: cada jogador é uma linha `j(nome, país, posição, clubes, títulos)`.
 * - Clubes: só os da lista CLUBS abaixo contam. Se faltar um clube em que o jogador passou,
 *   o jogo vai dizer que ele "não jogou lá" — então a lista de clubes de cada um precisa estar
 *   completa (entre os clubes da lista).
 * - Títulos: "copa" (campeão do mundo pela seleção), "champions", "libertadores",
 *   "melhor" (Bola de Ouro ou Melhor do Mundo da FIFA), "eu" (jogou na Europa num clube que não
 *   está na lista; quem tem clube europeu da lista já conta automaticamente).
 * - Posição: GOL, DEF (zagueiro ou lateral), MEI (volante ou meia), ATA.
 * - `foto`: texto de busca na Wikipédia, quando só o nome não acha a pessoa certa.
 */

export type FutPos = "GOL" | "DEF" | "MEI" | "ATA";
export type FutTag = "copa" | "champions" | "libertadores" | "melhor" | "eu";

export interface FutClub {
  id: string;
  name: string;
  short: string;
  /** Cores para o selo (quando o escudo não carregar). */
  colors: [string, string];
  europe: boolean;
  /** Título do artigo na Wikipédia em português (para o escudo). */
  wiki: string;
}

export interface Footballer {
  id: string;
  name: string;
  nat: string;
  pos: FutPos;
  clubs: string[];
  tags: FutTag[];
  /** Busca da foto na Wikipédia. */
  foto: string;
}

export const CLUBS: FutClub[] = [
  { id: "flamengo", name: "Flamengo", short: "FLA", colors: ["#c8102e", "#111111"], europe: false, wiki: "Clube de Regatas do Flamengo" },
  { id: "corinthians", name: "Corinthians", short: "COR", colors: ["#111111", "#ffffff"], europe: false, wiki: "Sport Club Corinthians Paulista" },
  { id: "palmeiras", name: "Palmeiras", short: "PAL", colors: ["#006437", "#ffffff"], europe: false, wiki: "Sociedade Esportiva Palmeiras" },
  { id: "saopaulo", name: "São Paulo", short: "SAO", colors: ["#e4002b", "#111111"], europe: false, wiki: "São Paulo Futebol Clube" },
  { id: "santos", name: "Santos", short: "SAN", colors: ["#ffffff", "#111111"], europe: false, wiki: "Santos Futebol Clube" },
  { id: "vasco", name: "Vasco", short: "VAS", colors: ["#111111", "#ffffff"], europe: false, wiki: "Club de Regatas Vasco da Gama" },
  { id: "fluminense", name: "Fluminense", short: "FLU", colors: ["#7a0026", "#00613c"], europe: false, wiki: "Fluminense Football Club" },
  { id: "botafogo", name: "Botafogo", short: "BOT", colors: ["#111111", "#ffffff"], europe: false, wiki: "Botafogo de Futebol e Regatas" },
  { id: "gremio", name: "Grêmio", short: "GRE", colors: ["#0d80bf", "#111111"], europe: false, wiki: "Grêmio Foot-Ball Porto Alegrense" },
  { id: "internacional", name: "Internacional", short: "INT", colors: ["#e30613", "#ffffff"], europe: false, wiki: "Sport Club Internacional" },
  { id: "cruzeiro", name: "Cruzeiro", short: "CRU", colors: ["#003da5", "#ffffff"], europe: false, wiki: "Cruzeiro Esporte Clube" },
  { id: "atletico-mg", name: "Atlético-MG", short: "CAM", colors: ["#111111", "#ffffff"], europe: false, wiki: "Clube Atlético Mineiro" },
  { id: "realmadrid", name: "Real Madrid", short: "RMA", colors: ["#ffffff", "#febe10"], europe: true, wiki: "Real Madrid Club de Fútbol" },
  { id: "barcelona", name: "Barcelona", short: "BAR", colors: ["#a50044", "#004d98"], europe: true, wiki: "Futbol Club Barcelona" },
  { id: "atletico-madrid", name: "Atlético de Madrid", short: "ATM", colors: ["#cb3524", "#272e61"], europe: true, wiki: "Club Atlético de Madrid" },
  { id: "milan", name: "Milan", short: "MIL", colors: ["#fb090b", "#111111"], europe: true, wiki: "Associazione Calcio Milan" },
  { id: "inter", name: "Inter de Milão", short: "INT", colors: ["#0068a8", "#111111"], europe: true, wiki: "Football Club Internazionale Milano" },
  { id: "juventus", name: "Juventus", short: "JUV", colors: ["#111111", "#ffffff"], europe: true, wiki: "Juventus Football Club" },
  { id: "roma", name: "Roma", short: "ROM", colors: ["#8e1f2f", "#f0bc42"], europe: true, wiki: "Associazione Sportiva Roma" },
  { id: "manutd", name: "Manchester United", short: "MUN", colors: ["#da291c", "#fbe122"], europe: true, wiki: "Manchester United Football Club" },
  { id: "mancity", name: "Manchester City", short: "MCI", colors: ["#6cabdd", "#1c2c5b"], europe: true, wiki: "Manchester City Football Club" },
  { id: "chelsea", name: "Chelsea", short: "CHE", colors: ["#034694", "#ffffff"], europe: true, wiki: "Chelsea Football Club" },
  { id: "liverpool", name: "Liverpool", short: "LIV", colors: ["#c8102e", "#00b2a9"], europe: true, wiki: "Liverpool Football Club" },
  { id: "arsenal", name: "Arsenal", short: "ARS", colors: ["#ef0107", "#ffffff"], europe: true, wiki: "Arsenal Football Club" },
  { id: "psg", name: "PSG", short: "PSG", colors: ["#004170", "#da291c"], europe: true, wiki: "Paris Saint-Germain Football Club" },
  { id: "bayern", name: "Bayern de Munique", short: "BAY", colors: ["#dc052d", "#0066b2"], europe: true, wiki: "FC Bayern München" },
];

export const NATIONS: Record<string, { name: string; flag: string; adj: string }> = {
  BR: { name: "Brasil", flag: "🇧🇷", adj: "Brasileiro" },
  AR: { name: "Argentina", flag: "🇦🇷", adj: "Argentino" },
  UY: { name: "Uruguai", flag: "🇺🇾", adj: "Uruguaio" },
  PT: { name: "Portugal", flag: "🇵🇹", adj: "Português" },
  FR: { name: "França", flag: "🇫🇷", adj: "Francês" },
  ES: { name: "Espanha", flag: "🇪🇸", adj: "Espanhol" },
  IT: { name: "Itália", flag: "🇮🇹", adj: "Italiano" },
  DE: { name: "Alemanha", flag: "🇩🇪", adj: "Alemão" },
  NL: { name: "Holanda", flag: "🇳🇱", adj: "Holandês" },
  EN: { name: "Inglaterra", flag: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", adj: "Inglês" },
  CO: { name: "Colômbia", flag: "🇨🇴", adj: "Colombiano" },
  CL: { name: "Chile", flag: "🇨🇱", adj: "Chileno" },
  PE: { name: "Peru", flag: "🇵🇪", adj: "Peruano" },
  BE: { name: "Bélgica", flag: "🇧🇪", adj: "Belga" },
  SE: { name: "Suécia", flag: "🇸🇪", adj: "Sueco" },
  NO: { name: "Noruega", flag: "🇳🇴", adj: "Norueguês" },
  PL: { name: "Polônia", flag: "🇵🇱", adj: "Polonês" },
  HR: { name: "Croácia", flag: "🇭🇷", adj: "Croata" },
  EG: { name: "Egito", flag: "🇪🇬", adj: "Egípcio" },
  CI: { name: "Costa do Marfim", flag: "🇨🇮", adj: "Marfinense" },
  CM: { name: "Camarões", flag: "🇨🇲", adj: "Camaronês" },
  LR: { name: "Libéria", flag: "🇱🇷", adj: "Liberiano" },
  UA: { name: "Ucrânia", flag: "🇺🇦", adj: "Ucraniano" },
};

const ids = new Map<string, number>();
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
function j(name: string, nat: string, pos: FutPos, clubs: string, tags = "", foto?: string): Footballer {
  let id = slug(name);
  const n = ids.get(id) ?? 0;
  ids.set(id, n + 1);
  if (n) id = `${id}-${n + 1}`;
  return { id, name, nat, pos, clubs: clubs ? clubs.split(",") : [], tags: (tags ? tags.split(",") : []) as FutTag[], foto: foto ?? `${name} futebolista` };
}

export const FOOTBALLERS: Footballer[] = [
  // Brasil: lendas
  j("Pelé", "BR", "ATA", "santos", "copa,libertadores"),
  j("Garrincha", "BR", "ATA", "botafogo,corinthians,flamengo", "copa"),
  j("Nilton Santos", "BR", "DEF", "botafogo", "copa"),
  j("Jairzinho", "BR", "ATA", "botafogo,cruzeiro", "copa,libertadores,eu"),
  j("Rivellino", "BR", "MEI", "corinthians,fluminense", "copa"),
  j("Tostão", "BR", "ATA", "cruzeiro,vasco", "copa"),
  j("Gérson", "BR", "MEI", "flamengo,botafogo,saopaulo,fluminense", "copa", "Gérson de Oliveira Nunes"),
  j("Carlos Alberto Torres", "BR", "DEF", "santos,fluminense,botafogo,flamengo", "copa"),
  j("Zico", "BR", "MEI", "flamengo", "libertadores,eu"),
  j("Sócrates", "BR", "MEI", "corinthians,flamengo,santos", "eu"),
  j("Falcão", "BR", "MEI", "internacional,saopaulo,roma", "", "Paulo Roberto Falcão"),
  j("Roberto Dinamite", "BR", "ATA", "vasco,barcelona"),
  j("Reinaldo", "BR", "ATA", "atletico-mg", "", "Reinaldo José de Lima"),
  j("Ademir da Guia", "BR", "MEI", "palmeiras"),
  j("Renato Gaúcho", "BR", "ATA", "gremio,flamengo,botafogo,fluminense,cruzeiro,roma", "libertadores"),
  j("Careca", "BR", "ATA", "saopaulo", "eu", "Careca futebolista Napoli"),
  // Brasil: anos 90 e 2000
  j("Romário", "BR", "ATA", "vasco,flamengo,fluminense,barcelona", "copa,melhor"),
  j("Ronaldo Fenômeno", "BR", "ATA", "cruzeiro,barcelona,inter,realmadrid,milan,corinthians", "copa,melhor", "Ronaldo Nazário futebolista"),
  j("Rivaldo", "BR", "MEI", "corinthians,palmeiras,barcelona,milan,cruzeiro,saopaulo", "copa,champions,melhor"),
  j("Ronaldinho Gaúcho", "BR", "MEI", "gremio,psg,barcelona,milan,flamengo,atletico-mg", "copa,champions,libertadores,melhor"),
  j("Kaká", "BR", "MEI", "saopaulo,milan,realmadrid", "copa,champions,melhor"),
  j("Cafu", "BR", "DEF", "saopaulo,palmeiras,roma,milan", "copa,champions,libertadores"),
  j("Roberto Carlos", "BR", "DEF", "palmeiras,inter,realmadrid,corinthians", "copa,champions"),
  j("Taffarel", "BR", "GOL", "internacional,atletico-mg", "copa,eu"),
  j("Leonardo", "BR", "MEI", "flamengo,saopaulo,milan,psg", "copa", "Leonardo Nascimento de Araújo"),
  j("Raí", "BR", "MEI", "saopaulo,psg", "copa,libertadores"),
  j("Marcos", "BR", "GOL", "palmeiras", "copa,libertadores", "Marcos Roberto Silveira Reis"),
  j("Dida", "BR", "GOL", "cruzeiro,corinthians,milan,gremio,internacional", "copa,champions,libertadores", "Dida goleiro"),
  j("Lúcio", "BR", "DEF", "internacional,bayern,inter,juventus,saopaulo,palmeiras", "copa,champions", "Lúcio zagueiro"),
  j("Kléberson", "BR", "MEI", "manutd,flamengo", "copa"),
  j("Gilberto Silva", "BR", "MEI", "atletico-mg,arsenal,gremio", "copa"),
  j("Edmílson", "BR", "DEF", "saopaulo,barcelona,palmeiras", "copa,champions", "Edmílson José Gomes de Moraes"),
  j("Denílson", "BR", "ATA", "saopaulo,palmeiras", "copa,eu", "Denílson de Oliveira Araújo"),
  j("Juninho Pernambucano", "BR", "MEI", "vasco", "libertadores,eu"),
  j("Rogério Ceni", "BR", "GOL", "saopaulo", "libertadores"),
  j("Alex", "BR", "MEI", "palmeiras,flamengo,cruzeiro", "libertadores,eu", "Alex de Souza"),
  j("Adriano Imperador", "BR", "ATA", "flamengo,inter,saopaulo,roma,corinthians", "", "Adriano Leite Ribeiro"),
  j("Júlio César", "BR", "GOL", "flamengo,inter", "champions", "Júlio César Soares de Espíndola"),
  j("Dani Alves", "BR", "DEF", "barcelona,juventus,psg,saopaulo", "champions"),
  j("Robinho", "BR", "ATA", "santos,realmadrid,mancity,milan,atletico-mg"),
  j("Luís Fabiano", "BR", "ATA", "saopaulo,vasco", "eu"),
  j("Fred", "BR", "ATA", "cruzeiro,fluminense,atletico-mg", "eu", "Fred futebolista Fluminense"),
  j("Fernandão", "BR", "ATA", "internacional,saopaulo", "libertadores,eu", "Fernandão futebolista Internacional"),
  j("Victor", "BR", "GOL", "gremio,atletico-mg", "libertadores", "Victor Leandro Bagy"),
  // Brasil: anos 2010 e hoje
  j("Neymar", "BR", "ATA", "santos,barcelona,psg", "libertadores,champions"),
  j("Paulo Henrique Ganso", "BR", "MEI", "santos,saopaulo,fluminense", "libertadores,eu"),
  j("Thiago Silva", "BR", "DEF", "fluminense,milan,psg,chelsea", "champions"),
  j("Marcelo", "BR", "DEF", "fluminense,realmadrid", "champions,libertadores", "Marcelo Vieira"),
  j("David Luiz", "BR", "DEF", "chelsea,psg,arsenal,flamengo", "champions,libertadores"),
  j("Oscar", "BR", "MEI", "saopaulo,internacional,chelsea", "", "Oscar dos Santos Emboaba"),
  j("Philippe Coutinho", "BR", "MEI", "vasco,inter,liverpool,barcelona,bayern", "champions"),
  j("Casemiro", "BR", "MEI", "saopaulo,realmadrid,manutd", "champions"),
  j("Alisson", "BR", "GOL", "internacional,roma,liverpool", "champions", "Alisson Becker"),
  j("Ederson", "BR", "GOL", "mancity", "champions", "Ederson Moraes"),
  j("Fernandinho", "BR", "MEI", "mancity", "eu", "Fernandinho futebolista Manchester City"),
  j("Roberto Firmino", "BR", "ATA", "liverpool", "champions"),
  j("Gabriel Jesus", "BR", "ATA", "palmeiras,mancity,arsenal"),
  j("Richarlison", "BR", "ATA", "fluminense", "eu"),
  j("Raphinha", "BR", "ATA", "barcelona", "", "Raphinha futebolista"),
  j("Vinícius Júnior", "BR", "ATA", "flamengo,realmadrid", "champions,melhor"),
  j("Rodrygo", "BR", "ATA", "santos,realmadrid", "champions", "Rodrygo Goes"),
  j("Éder Militão", "BR", "DEF", "saopaulo,realmadrid", "champions"),
  j("Endrick", "BR", "ATA", "palmeiras,realmadrid", "", "Endrick Felipe"),
  j("Marquinhos", "BR", "DEF", "corinthians,roma,psg", "champions", "Marquinhos zagueiro PSG"),
  j("Lucas Moura", "BR", "ATA", "saopaulo,psg", "eu"),
  j("Gabigol", "BR", "ATA", "santos,inter,flamengo,cruzeiro", "libertadores", "Gabriel Barbosa futebolista"),
  j("Bruno Henrique", "BR", "ATA", "santos,flamengo", "libertadores,eu", "Bruno Henrique Pinto"),
  j("Everton Ribeiro", "BR", "MEI", "cruzeiro,flamengo", "libertadores"),
  j("Everton Cebolinha", "BR", "ATA", "gremio,flamengo", "libertadores,eu"),
  j("Diego Ribas", "BR", "MEI", "santos,juventus,atletico-madrid,flamengo", "libertadores"),
  j("Luan", "BR", "ATA", "gremio,corinthians", "libertadores", "Luan Guilherme de Jesus Vieira"),
  j("Arthur Melo", "BR", "MEI", "gremio,barcelona,juventus,liverpool", "libertadores"),
  j("Weverton", "BR", "GOL", "palmeiras", "libertadores", "Weverton Pereira da Silva"),
  j("Raphael Veiga", "BR", "MEI", "palmeiras", "libertadores"),
  // Argentina
  j("Lionel Messi", "AR", "ATA", "barcelona,psg", "copa,champions,melhor"),
  j("Diego Maradona", "AR", "MEI", "barcelona", "copa,eu"),
  j("Ángel Di María", "AR", "ATA", "realmadrid,manutd,psg,juventus", "copa,champions"),
  j("Sergio Agüero", "AR", "ATA", "atletico-madrid,mancity,barcelona"),
  j("Carlos Tévez", "AR", "ATA", "corinthians,manutd,mancity,juventus", "champions,libertadores"),
  j("Juan Román Riquelme", "AR", "MEI", "barcelona", "libertadores"),
  j("Javier Zanetti", "AR", "DEF", "inter", "champions"),
  j("Gabriel Batistuta", "AR", "ATA", "roma,inter", "eu"),
  j("Hernán Crespo", "AR", "ATA", "milan,inter,chelsea", "libertadores"),
  j("Javier Mascherano", "AR", "MEI", "corinthians,liverpool,barcelona", "champions"),
  j("Gonzalo Higuaín", "AR", "ATA", "realmadrid,juventus,milan,chelsea"),
  j("Paulo Dybala", "AR", "ATA", "juventus,roma"),
  j("Lautaro Martínez", "AR", "ATA", "inter", "copa"),
  j("Julián Álvarez", "AR", "ATA", "mancity,atletico-madrid", "copa,champions,libertadores"),
  j("Emiliano Martínez", "AR", "GOL", "arsenal", "copa", "Emiliano Martínez goleiro"),
  j("Enzo Fernández", "AR", "MEI", "chelsea", "copa"),
  j("Diego Simeone", "AR", "MEI", "inter,atletico-madrid"),
  j("Darío Conca", "AR", "MEI", "vasco,fluminense,flamengo"),
  j("Andrés D'Alessandro", "AR", "MEI", "internacional", "libertadores,eu"),
  // Uruguai
  j("Luis Suárez", "UY", "ATA", "liverpool,barcelona,atletico-madrid,gremio", "champions", "Luis Suárez futebolista uruguaio"),
  j("Diego Forlán", "UY", "ATA", "manutd,atletico-madrid,inter,internacional"),
  j("Edinson Cavani", "UY", "ATA", "psg,manutd"),
  j("Diego Lugano", "UY", "DEF", "saopaulo,psg", "libertadores"),
  j("Loco Abreu", "UY", "ATA", "botafogo", "eu", "Sebastián Abreu"),
  j("Giorgian de Arrascaeta", "UY", "MEI", "cruzeiro,flamengo", "libertadores"),
  j("Federico Valverde", "UY", "MEI", "realmadrid", "champions"),
  // Portugal
  j("Cristiano Ronaldo", "PT", "ATA", "manutd,realmadrid,juventus", "champions,melhor"),
  j("Luís Figo", "PT", "ATA", "barcelona,realmadrid,inter", "champions,melhor"),
  j("Deco", "PT", "MEI", "barcelona,chelsea,fluminense", "champions", "Deco futebolista"),
  j("Pepe", "PT", "DEF", "realmadrid", "champions", "Pepe zagueiro português"),
  // França
  j("Zinédine Zidane", "FR", "MEI", "juventus,realmadrid", "copa,champions,melhor"),
  j("Thierry Henry", "FR", "ATA", "juventus,arsenal,barcelona", "copa,champions"),
  j("Kylian Mbappé", "FR", "ATA", "psg,realmadrid", "copa"),
  j("Antoine Griezmann", "FR", "ATA", "atletico-madrid,barcelona", "copa"),
  j("Karim Benzema", "FR", "ATA", "realmadrid", "champions,melhor"),
  j("Paul Pogba", "FR", "MEI", "manutd,juventus", "copa"),
  j("N'Golo Kanté", "FR", "MEI", "chelsea", "copa,champions"),
  j("Franck Ribéry", "FR", "ATA", "bayern", "champions"),
  j("Michel Platini", "FR", "MEI", "juventus", "champions,melhor"),
  // Espanha
  j("Andrés Iniesta", "ES", "MEI", "barcelona", "copa,champions"),
  j("Xavi", "ES", "MEI", "barcelona", "copa,champions", "Xavi Hernández"),
  j("Iker Casillas", "ES", "GOL", "realmadrid", "copa,champions"),
  j("Sergio Ramos", "ES", "DEF", "realmadrid,psg", "copa,champions"),
  j("Gerard Piqué", "ES", "DEF", "manutd,barcelona", "copa,champions"),
  j("Fernando Torres", "ES", "ATA", "atletico-madrid,liverpool,chelsea,milan", "copa,champions"),
  j("David Villa", "ES", "ATA", "barcelona,atletico-madrid", "copa,champions"),
  j("Sergio Busquets", "ES", "MEI", "barcelona", "copa,champions"),
  // Itália
  j("Andrea Pirlo", "IT", "MEI", "inter,milan,juventus", "copa,champions"),
  j("Gianluigi Buffon", "IT", "GOL", "juventus,psg", "copa"),
  j("Paolo Maldini", "IT", "DEF", "milan", "champions"),
  j("Alessandro Del Piero", "IT", "ATA", "juventus", "copa,champions"),
  j("Francesco Totti", "IT", "ATA", "roma", "copa"),
  j("Fabio Cannavaro", "IT", "DEF", "inter,juventus,realmadrid", "copa,melhor"),
  j("Roberto Baggio", "IT", "ATA", "juventus,milan,inter", "melhor"),
  j("Gennaro Gattuso", "IT", "MEI", "milan", "copa,champions"),
  j("Alessandro Nesta", "IT", "DEF", "milan", "copa,champions"),
  j("Filippo Inzaghi", "IT", "ATA", "juventus,milan", "copa,champions"),
  // Alemanha
  j("Franz Beckenbauer", "DE", "DEF", "bayern", "copa,champions,melhor"),
  j("Lothar Matthäus", "DE", "MEI", "bayern,inter", "copa,melhor"),
  j("Thomas Müller", "DE", "ATA", "bayern", "copa,champions"),
  j("Manuel Neuer", "DE", "GOL", "bayern", "copa,champions"),
  j("Philipp Lahm", "DE", "DEF", "bayern", "copa,champions"),
  j("Bastian Schweinsteiger", "DE", "MEI", "bayern,manutd", "copa,champions"),
  j("Toni Kroos", "DE", "MEI", "bayern,realmadrid", "copa,champions"),
  j("Miroslav Klose", "DE", "ATA", "bayern", "copa"),
  j("Michael Ballack", "DE", "MEI", "bayern,chelsea"),
  // Holanda
  j("Johan Cruyff", "NL", "ATA", "barcelona", "champions,melhor"),
  j("Marco van Basten", "NL", "ATA", "milan", "champions,melhor"),
  j("Ruud Gullit", "NL", "MEI", "milan,chelsea", "champions,melhor"),
  j("Clarence Seedorf", "NL", "MEI", "realmadrid,milan,inter,botafogo", "champions"),
  j("Arjen Robben", "NL", "ATA", "chelsea,realmadrid,bayern", "champions"),
  j("Robin van Persie", "NL", "ATA", "arsenal,manutd"),
  j("Virgil van Dijk", "NL", "DEF", "liverpool", "champions"),
  // Inglaterra
  j("David Beckham", "EN", "MEI", "manutd,realmadrid,milan,psg", "champions"),
  j("Wayne Rooney", "EN", "ATA", "manutd", "champions"),
  j("Steven Gerrard", "EN", "MEI", "liverpool", "champions"),
  j("Frank Lampard", "EN", "MEI", "chelsea,mancity", "champions"),
  j("Harry Kane", "EN", "ATA", "bayern", "eu"),
  j("Michael Owen", "EN", "ATA", "liverpool,realmadrid,manutd", "melhor"),
  // Resto do mundo
  j("Zlatan Ibrahimović", "SE", "ATA", "juventus,inter,barcelona,milan,psg,manutd"),
  j("Erling Haaland", "NO", "ATA", "mancity", "champions"),
  j("Robert Lewandowski", "PL", "ATA", "bayern,barcelona", "champions,melhor"),
  j("Luka Modrić", "HR", "MEI", "realmadrid", "champions,melhor"),
  j("Mohamed Salah", "EG", "ATA", "chelsea,roma,liverpool", "champions"),
  j("Didier Drogba", "CI", "ATA", "chelsea", "champions"),
  j("Samuel Eto'o", "CM", "ATA", "barcelona,inter,chelsea", "champions"),
  j("George Weah", "LR", "ATA", "milan,psg,chelsea,mancity", "melhor"),
  j("Kevin De Bruyne", "BE", "MEI", "chelsea,mancity", "champions"),
  j("Eden Hazard", "BE", "ATA", "chelsea,realmadrid", "champions"),
  j("Thibaut Courtois", "BE", "GOL", "atletico-madrid,chelsea,realmadrid", "champions"),
  j("Andriy Shevchenko", "UA", "ATA", "milan,chelsea", "champions,melhor"),
  j("Radamel Falcao", "CO", "ATA", "atletico-madrid,manutd,chelsea"),
  j("James Rodríguez", "CO", "MEI", "realmadrid,bayern,saopaulo", "champions"),
  j("Arturo Vidal", "CL", "MEI", "juventus,bayern,barcelona,inter,flamengo", "libertadores"),
  j("Alexis Sánchez", "CL", "ATA", "barcelona,arsenal,manutd,inter"),
  j("Paolo Guerrero", "PE", "ATA", "bayern,corinthians,flamengo,internacional", "libertadores"),
];

/* ---------- casas (condições) ---------- */

export type FutCondKind = "club" | "nat" | "pos" | "tag";
export interface FutCond {
  id: string;
  kind: FutCondKind;
  value: string;
  label: string;
}

const TAG_LABEL: Record<FutTag, string> = {
  copa: "Campeão do Mundo",
  champions: "Campeão da Champions",
  libertadores: "Campeão da Libertadores",
  melhor: "Melhor do Mundo",
  eu: "Jogou na Europa",
};
export const TAG_ICON: Record<FutTag, string> = { copa: "🏆", champions: "⭐", libertadores: "🏆", melhor: "🥇", eu: "✈️" };
const POS_LABEL: Record<FutPos, string> = { GOL: "Goleiro", DEF: "Defensor", MEI: "Meio-campo", ATA: "Atacante" };
export const POS_ICON: Record<FutPos, string> = { GOL: "🧤", DEF: "🛡️", MEI: "🎯", ATA: "⚽" };

export const CLUB_BY_ID = new Map(CLUBS.map((c) => [c.id, c]));
export const FOOTBALLER_BY_ID = new Map(FOOTBALLERS.map((f) => [f.id, f]));

/** Jogou na Europa: tem clube europeu da lista ou a marca "eu". */
export const playedInEurope = (f: Footballer) => f.tags.includes("eu") || f.clubs.some((c) => CLUB_BY_ID.get(c)?.europe);

export const FUT_CONDS: FutCond[] = [
  ...CLUBS.map((c) => ({ id: `club:${c.id}`, kind: "club" as const, value: c.id, label: c.name })),
  ...Object.entries(NATIONS).map(([code, n]) => ({ id: `nat:${code}`, kind: "nat" as const, value: code, label: n.adj })),
  ...(Object.keys(POS_LABEL) as FutPos[]).map((p) => ({ id: `pos:${p}`, kind: "pos" as const, value: p, label: POS_LABEL[p] })),
  ...(Object.keys(TAG_LABEL) as FutTag[]).map((t) => ({ id: `tag:${t}`, kind: "tag" as const, value: t, label: TAG_LABEL[t] })),
];
export const COND_BY_ID = new Map(FUT_CONDS.map((c) => [c.id, c]));

export function fits(f: Footballer, condId: string): boolean {
  const c = COND_BY_ID.get(condId);
  if (!c) return false;
  switch (c.kind) {
    case "club":
      return f.clubs.includes(c.value);
    case "nat":
      return f.nat === c.value;
    case "pos":
      return f.pos === c.value;
    case "tag":
      return c.value === "eu" ? playedInEurope(f) : f.tags.includes(c.value as FutTag);
  }
}
