/** "1 jogo" / "3 jogos": pt-BR count with the right noun form instead of "jogo(s)". */
export const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;
