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
  PY: { name: "Paraguai", flag: "🇵🇾", adj: "Paraguaio" },
  MX: { name: "México", flag: "🇲🇽", adj: "Mexicano" },
  DK: { name: "Dinamarca", flag: "🇩🇰", adj: "Dinamarquês" },
  CZ: { name: "Tchéquia", flag: "🇨🇿", adj: "Tcheco" },
  SN: { name: "Senegal", flag: "🇸🇳", adj: "Senegalês" },
  GH: { name: "Gana", flag: "🇬🇭", adj: "Ganês" },
  MA: { name: "Marrocos", flag: "🇲🇦", adj: "Marroquino" },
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

  /* ---------- segunda leva ---------- */
  // Brasil: lendas
  j("Zagallo", "BR", "ATA", "flamengo,botafogo", "copa", "Mário Zagallo"),
  j("Didi", "BR", "MEI", "fluminense,botafogo,realmadrid", "copa", "Didi futebolista Botafogo"),
  j("Vavá", "BR", "ATA", "vasco,atletico-madrid,palmeiras", "copa", "Vavá futebolista"),
  j("Djalma Santos", "BR", "DEF", "palmeiras", "copa"),
  j("Bebeto", "BR", "ATA", "flamengo,vasco,cruzeiro,botafogo", "copa,eu", "Bebeto futebolista"),
  j("Dunga", "BR", "MEI", "internacional,corinthians,santos,vasco", "copa,eu", "Dunga futebolista"),
  j("Aldair", "BR", "DEF", "flamengo,roma", "copa", "Aldair futebolista"),
  j("Edmundo", "BR", "ATA", "vasco,palmeiras,flamengo,corinthians,santos,cruzeiro,fluminense", "eu", "Edmundo Alves de Souza Neto"),
  j("Juninho Paulista", "BR", "MEI", "saopaulo,atletico-madrid,vasco,flamengo,palmeiras", "copa,libertadores"),
  j("Roque Júnior", "BR", "DEF", "palmeiras,milan", "copa,champions,libertadores"),
  j("Belletti", "BR", "DEF", "cruzeiro,saopaulo,atletico-mg,barcelona,chelsea,fluminense", "copa,champions", "Juliano Belletti"),
  j("Emerson", "BR", "MEI", "gremio,roma,juventus,realmadrid,milan,santos", "libertadores", "Emerson Ferreira da Rosa"),
  j("Zé Roberto", "BR", "MEI", "flamengo,realmadrid,bayern,santos,gremio,palmeiras", "eu", "José Roberto da Silva Júnior"),
  j("Edu Gaspar", "BR", "MEI", "corinthians,arsenal"),
  // Brasil: anos 2000 e 2010
  j("Maicon", "BR", "DEF", "cruzeiro,inter,mancity,roma", "champions", "Maicon Douglas Sisenando"),
  j("Cicinho", "BR", "DEF", "atletico-mg,saopaulo,realmadrid,roma", "libertadores", "Cicinho lateral"),
  j("Juan", "BR", "DEF", "flamengo,roma,internacional", "eu", "Juan Silveira dos Santos"),
  j("Elano", "BR", "MEI", "santos,mancity,gremio,flamengo", "eu", "Elano Blumer"),
  j("Hernanes", "BR", "MEI", "saopaulo,inter,juventus", "eu", "Hernanes futebolista"),
  j("Felipe Melo", "BR", "MEI", "flamengo,cruzeiro,gremio,juventus,inter,palmeiras,fluminense", "libertadores"),
  j("Alexandre Pato", "BR", "ATA", "internacional,milan,corinthians,chelsea,saopaulo", "eu"),
  j("Ricardo Oliveira", "BR", "ATA", "santos,saopaulo,milan,atletico-mg", "eu", "Ricardo Oliveira futebolista"),
  j("Diego Souza", "BR", "MEI", "fluminense,flamengo,gremio,palmeiras,atletico-mg,vasco,cruzeiro,saopaulo,botafogo", "eu", "Diego Souza futebolista"),
  j("Thiago Neves", "BR", "MEI", "fluminense,flamengo,cruzeiro,gremio", "eu"),
  j("Diego Tardelli", "BR", "ATA", "saopaulo,flamengo,atletico-mg,gremio,santos", "libertadores,eu"),
  j("Jô", "BR", "ATA", "corinthians,mancity,internacional,atletico-mg", "libertadores", "Jô futebolista"),
  j("Hulk", "BR", "ATA", "atletico-mg", "eu", "Hulk futebolista"),
  j("Ramires", "BR", "MEI", "cruzeiro,chelsea,palmeiras", "champions", "Ramires futebolista"),
  j("Lucas Leiva", "BR", "MEI", "gremio,liverpool", "eu"),
  j("Paulinho", "BR", "MEI", "corinthians,barcelona", "libertadores", "José Paulo Bezerra Maciel Júnior"),
  j("Willian", "BR", "MEI", "corinthians,chelsea,arsenal", "eu", "Willian Borges da Silva"),
  j("Danilo", "BR", "DEF", "santos,realmadrid,mancity,juventus,flamengo", "champions,libertadores", "Danilo Luiz da Silva"),
  j("Alex Sandro", "BR", "DEF", "santos,juventus,flamengo", "libertadores"),
  j("Fabinho", "BR", "MEI", "realmadrid,liverpool", "champions", "Fabinho futebolista 1993"),
  j("Filipe Luís", "BR", "DEF", "atletico-madrid,chelsea,flamengo", "libertadores"),
  j("Rafinha", "BR", "DEF", "bayern,flamengo,gremio,saopaulo", "champions,libertadores", "Márcio Rafael Ferreira de Souza"),
  j("Diego Alves", "BR", "GOL", "atletico-mg,flamengo", "libertadores,eu", "Diego Alves goleiro"),
  j("Cássio", "BR", "GOL", "gremio,corinthians,cruzeiro", "libertadores,eu", "Cássio Ramos"),
  j("Fábio", "BR", "GOL", "vasco,cruzeiro,fluminense", "libertadores", "Fábio Deivson Lopes Maciel"),
  j("Guilherme Arana", "BR", "DEF", "corinthians,atletico-mg", "eu"),
  // Brasil: hoje
  j("Pedro", "BR", "ATA", "fluminense,flamengo", "libertadores,eu", "Pedro Guilherme Abreu dos Santos"),
  j("Lucas Paquetá", "BR", "MEI", "flamengo,milan", "eu"),
  j("Gabriel Martinelli", "BR", "ATA", "arsenal"),
  j("Gabriel Magalhães", "BR", "DEF", "arsenal", "", "Gabriel Magalhães zagueiro"),
  j("Antony", "BR", "ATA", "saopaulo,manutd", "eu", "Antony futebolista"),
  j("Bremer", "BR", "DEF", "juventus", "", "Gleison Bremer"),
  j("Matheus Cunha", "BR", "ATA", "atletico-madrid,manutd"),
  j("João Pedro", "BR", "ATA", "fluminense,chelsea", "", "João Pedro Junqueira de Jesus"),
  j("Andreas Pereira", "BR", "MEI", "manutd,flamengo,palmeiras"),
  j("Savinho", "BR", "ATA", "atletico-mg,mancity", "eu", "Sávio Moreira de Oliveira"),
  j("Vitor Roque", "BR", "ATA", "barcelona,palmeiras"),
  j("Estêvão", "BR", "ATA", "palmeiras,chelsea", "", "Estêvão Willian"),
  j("Alex Telles", "BR", "DEF", "gremio,inter,manutd,botafogo", "libertadores"),
  j("Luiz Henrique", "BR", "ATA", "fluminense,botafogo", "libertadores,eu", "Luiz Henrique futebolista 2001"),
  j("Igor Jesus", "BR", "ATA", "botafogo", "libertadores,eu"),
  j("Nino", "BR", "DEF", "fluminense", "libertadores,eu", "Marcilio Florencio Mota Filho"),
  j("Jefferson", "BR", "GOL", "botafogo", "eu", "Jefferson de Oliveira Galvão"),
  j("Nilmar", "BR", "ATA", "internacional,corinthians,santos", "eu"),
  j("Alan Patrick", "BR", "MEI", "santos,internacional,palmeiras,flamengo", "eu"),
  j("Réver", "BR", "DEF", "gremio,atletico-mg,internacional,flamengo", "libertadores,eu"),
  // Argentina
  j("Mario Kempes", "AR", "ATA", "", "copa,eu"),
  j("Juan Sebastián Verón", "AR", "MEI", "manutd,chelsea,inter", "libertadores"),
  j("Fernando Redondo", "AR", "MEI", "realmadrid,milan", "champions"),
  j("Esteban Cambiasso", "AR", "MEI", "realmadrid,inter", "champions"),
  j("Walter Samuel", "AR", "DEF", "roma,realmadrid,inter", "champions,libertadores"),
  j("Gabriel Heinze", "AR", "DEF", "psg,manutd,realmadrid,roma"),
  j("Martín Palermo", "AR", "ATA", "", "libertadores,eu"),
  j("Javier Pastore", "AR", "MEI", "psg,roma"),
  j("Ezequiel Lavezzi", "AR", "ATA", "psg", "eu"),
  j("Mauro Icardi", "AR", "ATA", "inter,psg"),
  j("Rodrigo De Paul", "AR", "MEI", "atletico-madrid", "copa"),
  j("Alexis Mac Allister", "AR", "MEI", "liverpool", "copa"),
  j("Nicolás Otamendi", "AR", "DEF", "mancity", "copa"),
  j("Cristian Romero", "AR", "DEF", "juventus", "copa,eu", "Cristian Romero zagueiro"),
  j("Leandro Paredes", "AR", "MEI", "roma,psg,juventus", "copa"),
  j("Ángel Correa", "AR", "ATA", "atletico-madrid", "copa"),
  j("Alejandro Garnacho", "AR", "ATA", "manutd,chelsea"),
  j("Lucas Pratto", "AR", "ATA", "atletico-mg,saopaulo", "libertadores"),
  j("Walter Montillo", "AR", "MEI", "cruzeiro,santos"),
  j("Germán Cano", "AR", "ATA", "vasco,fluminense", "libertadores"),
  j("Thiago Almada", "AR", "MEI", "botafogo,atletico-madrid", "copa,libertadores"),
  j("Pablo Vegetti", "AR", "ATA", "vasco"),
  // Uruguai
  j("Enzo Francescoli", "UY", "ATA", "", "libertadores,eu"),
  j("Álvaro Recoba", "UY", "ATA", "inter"),
  j("Diego Godín", "UY", "DEF", "atletico-madrid,inter"),
  j("José María Giménez", "UY", "DEF", "atletico-madrid"),
  j("Ronald Araújo", "UY", "DEF", "barcelona"),
  j("Darwin Núñez", "UY", "ATA", "liverpool"),
  j("Rodrigo Bentancur", "UY", "MEI", "juventus"),
  j("Nicolás Lodeiro", "UY", "MEI", "botafogo,corinthians", "eu"),
  j("Nicolás De La Cruz", "UY", "MEI", "flamengo", "libertadores"),
  j("Matías Viña", "UY", "DEF", "palmeiras,roma,flamengo"),
  // Portugal
  j("Eusébio", "PT", "ATA", "", "champions,melhor,eu"),
  j("Rui Costa", "PT", "MEI", "milan", "champions", "Rui Costa futebolista"),
  j("Paulo Futre", "PT", "ATA", "atletico-madrid,milan", "champions"),
  j("Ricardo Carvalho", "PT", "DEF", "chelsea,realmadrid", "champions"),
  j("Nani", "PT", "ATA", "manutd", "champions", "Nani futebolista"),
  j("João Cancelo", "PT", "DEF", "juventus,inter,mancity,bayern,barcelona"),
  j("Bernardo Silva", "PT", "MEI", "mancity", "champions"),
  j("Bruno Fernandes", "PT", "MEI", "manutd", "", "Bruno Fernandes futebolista"),
  j("Rúben Dias", "PT", "DEF", "mancity", "champions"),
  j("João Félix", "PT", "ATA", "atletico-madrid,chelsea,barcelona,milan"),
  j("Vitinha", "PT", "MEI", "psg", "champions", "Vitinha futebolista 2000"),
  j("Nuno Mendes", "PT", "DEF", "psg", "champions"),
  // França
  j("Jean-Pierre Papin", "FR", "ATA", "milan,bayern", "champions,melhor"),
  j("Eric Cantona", "FR", "ATA", "manutd"),
  j("Didier Deschamps", "FR", "MEI", "juventus,chelsea", "copa,champions"),
  j("Marcel Desailly", "FR", "DEF", "milan,chelsea", "copa,champions"),
  j("Lilian Thuram", "FR", "DEF", "juventus,barcelona", "copa"),
  j("Patrick Vieira", "FR", "MEI", "milan,arsenal,juventus,inter,mancity", "copa"),
  j("Claude Makélélé", "FR", "MEI", "realmadrid,chelsea,psg", "champions"),
  j("Robert Pirès", "FR", "MEI", "arsenal", "copa"),
  j("David Trezeguet", "FR", "ATA", "juventus", "copa"),
  j("Nicolas Anelka", "FR", "ATA", "psg,arsenal,realmadrid,liverpool,mancity,chelsea,juventus", "champions"),
  j("Olivier Giroud", "FR", "ATA", "arsenal,chelsea,milan", "copa,champions"),
  j("Hugo Lloris", "FR", "GOL", "", "copa,eu"),
  j("Raphaël Varane", "FR", "DEF", "realmadrid,manutd", "copa,champions"),
  j("Samir Nasri", "FR", "MEI", "arsenal,mancity"),
  j("Lucas Hernández", "FR", "DEF", "atletico-madrid,bayern,psg", "copa,champions", "Lucas Hernández zagueiro"),
  j("Benjamin Pavard", "FR", "DEF", "bayern,inter", "copa,champions"),
  j("Kingsley Coman", "FR", "ATA", "psg,juventus,bayern", "champions"),
  j("Ousmane Dembélé", "FR", "ATA", "barcelona,psg", "copa,champions,melhor"),
  j("Aurélien Tchouaméni", "FR", "MEI", "realmadrid", "champions"),
  j("Eduardo Camavinga", "FR", "MEI", "realmadrid", "champions"),
  j("William Saliba", "FR", "DEF", "arsenal"),
  j("Mike Maignan", "FR", "GOL", "milan"),
  j("Dimitri Payet", "FR", "MEI", "vasco", "eu"),
  // Espanha
  j("Pep Guardiola", "ES", "MEI", "barcelona,roma", "champions"),
  j("Luis Enrique", "ES", "MEI", "realmadrid,barcelona", "", "Luis Enrique futebolista"),
  j("Fernando Hierro", "ES", "DEF", "realmadrid", "champions"),
  j("Raúl", "ES", "ATA", "realmadrid", "champions", "Raúl González Blanco"),
  j("Carles Puyol", "ES", "DEF", "barcelona", "copa,champions"),
  j("Xabi Alonso", "ES", "MEI", "liverpool,realmadrid,bayern", "copa,champions"),
  j("Cesc Fàbregas", "ES", "MEI", "arsenal,barcelona,chelsea", "copa,champions"),
  j("David Silva", "ES", "MEI", "mancity", "copa", "David Silva futebolista espanhol"),
  j("Juan Mata", "ES", "MEI", "chelsea,manutd", "copa,champions"),
  j("Thiago Alcântara", "ES", "MEI", "barcelona,bayern,liverpool", "champions"),
  j("Jordi Alba", "ES", "DEF", "barcelona", "champions"),
  j("Dani Carvajal", "ES", "DEF", "realmadrid", "champions"),
  j("Isco", "ES", "MEI", "realmadrid", "champions", "Isco futebolista"),
  j("Koke", "ES", "MEI", "atletico-madrid", "", "Koke futebolista"),
  j("David de Gea", "ES", "GOL", "atletico-madrid,manutd"),
  j("Álvaro Morata", "ES", "ATA", "realmadrid,juventus,chelsea,atletico-madrid,milan", "champions"),
  j("Rodri", "ES", "MEI", "atletico-madrid,mancity", "champions,melhor", "Rodri futebolista 1996"),
  j("Pedri", "ES", "MEI", "barcelona", "", "Pedri futebolista"),
  j("Lamine Yamal", "ES", "ATA", "barcelona"),
  // Itália
  j("Dino Zoff", "IT", "GOL", "juventus", "copa"),
  j("Paolo Rossi", "IT", "ATA", "juventus,milan", "copa,champions,melhor"),
  j("Franco Baresi", "IT", "DEF", "milan", "champions"),
  j("Christian Vieri", "IT", "ATA", "juventus,atletico-madrid,inter,milan"),
  j("Gianluca Zambrotta", "IT", "DEF", "juventus,barcelona,milan", "copa"),
  j("Marco Materazzi", "IT", "DEF", "inter", "copa,champions"),
  j("Fabio Grosso", "IT", "DEF", "inter,juventus", "copa"),
  j("Daniele De Rossi", "IT", "MEI", "roma", "copa"),
  j("Antonio Cassano", "IT", "ATA", "roma,realmadrid,milan,inter"),
  j("Giorgio Chiellini", "IT", "DEF", "juventus"),
  j("Leonardo Bonucci", "IT", "DEF", "inter,juventus,milan"),
  j("Mario Balotelli", "IT", "ATA", "inter,mancity,milan,liverpool", "champions"),
  j("Marco Verratti", "IT", "MEI", "psg"),
  j("Gianluigi Donnarumma", "IT", "GOL", "milan,psg,mancity", "champions"),
  j("Nicolò Barella", "IT", "MEI", "inter"),
  j("Federico Chiesa", "IT", "ATA", "juventus,liverpool"),
  // Alemanha
  j("Gerd Müller", "DE", "ATA", "bayern", "copa,champions,melhor"),
  j("Karl-Heinz Rummenigge", "DE", "ATA", "bayern,inter", "champions,melhor"),
  j("Andreas Brehme", "DE", "DEF", "bayern,inter", "copa"),
  j("Rudi Völler", "DE", "ATA", "roma", "copa,champions"),
  j("Jürgen Klinsmann", "DE", "ATA", "inter,bayern", "copa"),
  j("Oliver Kahn", "DE", "GOL", "bayern", "champions"),
  j("Mesut Özil", "DE", "MEI", "realmadrid,arsenal", "copa"),
  j("Sami Khedira", "DE", "MEI", "realmadrid,juventus", "copa,champions"),
  j("Mario Götze", "DE", "MEI", "bayern", "copa"),
  j("Jérôme Boateng", "DE", "DEF", "mancity,bayern", "copa,champions"),
  j("Mats Hummels", "DE", "DEF", "bayern,roma", "copa"),
  j("Joshua Kimmich", "DE", "MEI", "bayern", "champions"),
  j("İlkay Gündoğan", "DE", "MEI", "mancity,barcelona", "champions"),
  j("Leroy Sané", "DE", "ATA", "mancity,bayern"),
  j("Antonio Rüdiger", "DE", "DEF", "roma,chelsea,realmadrid", "champions"),
  j("Kai Havertz", "DE", "MEI", "chelsea,arsenal", "champions"),
  j("Jamal Musiala", "DE", "MEI", "bayern"),
  // Holanda
  j("Ronald Koeman", "NL", "DEF", "barcelona", "champions"),
  j("Frank Rijkaard", "NL", "MEI", "milan", "champions"),
  j("Dennis Bergkamp", "NL", "ATA", "inter,arsenal"),
  j("Marc Overmars", "NL", "ATA", "arsenal,barcelona", "champions"),
  j("Edgar Davids", "NL", "MEI", "milan,juventus,barcelona,inter", "champions"),
  j("Patrick Kluivert", "NL", "ATA", "milan,barcelona", "champions"),
  j("Edwin van der Sar", "NL", "GOL", "juventus,manutd", "champions"),
  j("Ruud van Nistelrooy", "NL", "ATA", "manutd,realmadrid"),
  j("Wesley Sneijder", "NL", "MEI", "realmadrid,inter", "champions"),
  j("Memphis Depay", "NL", "ATA", "manutd,barcelona,atletico-madrid,corinthians"),
  j("Frenkie de Jong", "NL", "MEI", "barcelona"),
  j("Matthijs de Ligt", "NL", "DEF", "juventus,bayern,manutd"),
  // Inglaterra
  j("Bobby Charlton", "EN", "MEI", "manutd", "copa,champions,melhor"),
  j("Gary Lineker", "EN", "ATA", "barcelona"),
  j("Paul Scholes", "EN", "MEI", "manutd", "champions"),
  j("Rio Ferdinand", "EN", "DEF", "manutd", "champions"),
  j("John Terry", "EN", "DEF", "chelsea", "champions"),
  j("Ashley Cole", "EN", "DEF", "arsenal,chelsea,roma", "champions"),
  j("Sol Campbell", "EN", "DEF", "arsenal"),
  j("Jamie Carragher", "EN", "DEF", "liverpool", "champions"),
  j("Owen Hargreaves", "EN", "MEI", "bayern,manutd,mancity", "champions"),
  j("Raheem Sterling", "EN", "ATA", "liverpool,mancity,chelsea,arsenal"),
  j("Kyle Walker", "EN", "DEF", "mancity,milan", "champions"),
  j("Phil Foden", "EN", "MEI", "mancity", "champions"),
  j("Marcus Rashford", "EN", "ATA", "manutd,barcelona"),
  j("Jadon Sancho", "EN", "ATA", "manutd,chelsea"),
  j("Trent Alexander-Arnold", "EN", "DEF", "liverpool,realmadrid", "champions"),
  j("Bukayo Saka", "EN", "ATA", "arsenal"),
  j("Declan Rice", "EN", "MEI", "arsenal"),
  j("Jude Bellingham", "EN", "MEI", "realmadrid", "champions"),
  // Resto do mundo
  j("Michael Laudrup", "DK", "MEI", "juventus,barcelona,realmadrid", "champions"),
  j("Peter Schmeichel", "DK", "GOL", "manutd,mancity", "champions"),
  j("Christian Eriksen", "DK", "MEI", "inter,manutd"),
  j("Pavel Nedvěd", "CZ", "MEI", "juventus", "melhor"),
  j("Petr Čech", "CZ", "GOL", "chelsea,arsenal", "champions"),
  j("Henrik Larsson", "SE", "ATA", "barcelona,manutd", "champions"),
  j("Ole Gunnar Solskjær", "NO", "ATA", "manutd", "champions"),
  j("Martin Ødegaard", "NO", "MEI", "realmadrid,arsenal"),
  j("Wojciech Szczęsny", "PL", "GOL", "arsenal,roma,juventus,barcelona"),
  j("Davor Šuker", "HR", "ATA", "realmadrid,arsenal", "champions"),
  j("Zvonimir Boban", "HR", "MEI", "milan", "champions"),
  j("Ivan Rakitić", "HR", "MEI", "barcelona", "champions"),
  j("Mario Mandžukić", "HR", "ATA", "bayern,atletico-madrid,juventus,milan", "champions"),
  j("Ivan Perišić", "HR", "ATA", "inter,bayern", "champions"),
  j("Marcelo Brozović", "HR", "MEI", "inter"),
  j("Joško Gvardiol", "HR", "DEF", "mancity"),
  j("Romelu Lukaku", "BE", "ATA", "chelsea,manutd,inter,roma"),
  j("Vincent Kompany", "BE", "DEF", "mancity"),
  j("Sadio Mané", "SN", "ATA", "liverpool,bayern", "champions"),
  j("Yaya Touré", "CI", "MEI", "barcelona,mancity", "champions"),
  j("Kolo Touré", "CI", "DEF", "arsenal,mancity,liverpool"),
  j("Michael Essien", "GH", "MEI", "chelsea,realmadrid,milan", "champions"),
  j("Achraf Hakimi", "MA", "DEF", "realmadrid,inter,psg", "champions"),
  j("Hugo Sánchez", "MX", "ATA", "atletico-madrid,realmadrid"),
  j("Rafael Márquez", "MX", "DEF", "barcelona", "champions"),
  j("Javier Hernández", "MX", "ATA", "manutd,realmadrid", "", "Javier Hernández Chicharito"),
  j("Carlos Gamarra", "PY", "DEF", "internacional,corinthians,atletico-madrid,flamengo,inter,palmeiras"),
  j("Roque Santa Cruz", "PY", "ATA", "bayern", "champions"),
  j("José Luis Chilavert", "PY", "GOL", "", "eu"),
  j("Gustavo Gómez", "PY", "DEF", "milan,palmeiras", "libertadores", "Gustavo Gómez zagueiro"),
  j("Carlos Valderrama", "CO", "MEI", "", "eu"),
  j("René Higuita", "CO", "GOL", "", "libertadores,eu"),
  j("Freddy Rincón", "CO", "MEI", "palmeiras,realmadrid,corinthians,santos,cruzeiro"),
  j("Juan Cuadrado", "CO", "ATA", "chelsea,juventus,inter"),
  j("Yerry Mina", "CO", "DEF", "palmeiras,barcelona"),
  j("Luis Díaz", "CO", "ATA", "liverpool,bayern", "", "Luis Díaz futebolista colombiano"),
  j("Jhon Arias", "CO", "ATA", "fluminense", "libertadores,eu"),
  j("Elías Figueroa", "CL", "DEF", "internacional"),
  j("Iván Zamorano", "CL", "ATA", "realmadrid,inter"),
  j("Marcelo Salas", "CL", "ATA", "juventus", "eu"),
  j("Claudio Bravo", "CL", "GOL", "barcelona,mancity"),
  j("Charles Aránguiz", "CL", "MEI", "internacional", "eu"),
  j("Eduardo Vargas", "CL", "ATA", "gremio,atletico-mg", "eu"),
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
