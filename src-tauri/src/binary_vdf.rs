//! Steam binary VDF (KeyValues): a map of typed, NUL-terminated keys, closed by 0x08.

const MAP: u8 = 0x00;
const STR: u8 = 0x01;
const INT: u8 = 0x02;
pub(crate) const END: u8 = 0x08;

/// Strings and keys stay raw bytes: older entries may hold ANSI text that must be written back untouched.
pub(crate) type Map = Vec<(Vec<u8>, Node)>;

#[derive(Debug, Clone, PartialEq)]
pub(crate) enum Node {
    Map(Map),
    Str(Vec<u8>),
    Int(i32),
}

fn read_cstr(buf: &[u8], pos: &mut usize) -> Result<Vec<u8>, String> {
    let end = buf[*pos..].iter().position(|&b| b == 0).ok_or("VDF truncado")? + *pos;
    let s = buf[*pos..end].to_vec();
    *pos = end + 1;
    Ok(s)
}

pub(crate) fn parse_map(buf: &[u8], pos: &mut usize, depth: usize) -> Result<Map, String> {
    if depth > 16 {
        return Err("VDF aninhado demais".into());
    }
    let mut out = Vec::new();
    loop {
        let kind = *buf.get(*pos).ok_or("VDF truncado")?;
        *pos += 1;
        if kind == END {
            return Ok(out);
        }
        let key = read_cstr(buf, pos)?;
        let node = match kind {
            MAP => Node::Map(parse_map(buf, pos, depth + 1)?),
            STR => Node::Str(read_cstr(buf, pos)?),
            INT => {
                let bytes: [u8; 4] = buf.get(*pos..*pos + 4).ok_or("VDF truncado")?.try_into().map_err(|_| "VDF truncado")?;
                *pos += 4;
                Node::Int(i32::from_le_bytes(bytes))
            }
            other => return Err(format!("Tipo VDF não suportado: {other:#04x}")),
        };
        out.push((key, node));
    }
}

pub(crate) fn write_map(out: &mut Vec<u8>, map: &[(Vec<u8>, Node)]) {
    for (key, node) in map {
        let kind = match node { Node::Map(_) => MAP, Node::Str(_) => STR, Node::Int(_) => INT };
        out.push(kind);
        out.extend_from_slice(key);
        out.push(0);
        match node {
            Node::Map(m) => write_map(out, m),
            Node::Str(s) => { out.extend_from_slice(s); out.push(0); }
            Node::Int(i) => out.extend_from_slice(&i.to_le_bytes()),
        }
    }
    out.push(END);
}
