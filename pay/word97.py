"""Read only single-piece Word 97 files in the two checked public wage layouts."""
from __future__ import annotations

import io
import struct

from readers import Review

OLE = b'\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1'


def single_piece(word, table):
    """Read a complete, contiguous UTF-16 main story, never scan raw bytes for old/deleted text."""
    if (len(word)<426 or word[:4]!=b'\xec\xa5\xc1\x00' or
            any(struct.unpack_from('<H',word,off)[0]!=size for off,size in ((32,14),(62,22),(152,164)))):
        raise Review('structure')
    # Exact Word 97 export layout in the published WPS reports. Reject encryption, fast saves,
    # mixed encodings and alternate streams instead of guessing at offsets or piecing text together.
    if struct.unpack_from('<H',word,10)[0]!=0x5014:
        raise Review('format')
    first,end = struct.unpack_from('<II',word,24)
    length = struct.unpack_from('<I',word,76)[0]
    offset,size = struct.unpack_from('<II',word,418)
    if (size!=21 or offset+size>len(table) or first!=2048 or not 0<length<100000
            or not first+length*2<=end<=len(word)):
        raise Review('structure')
    piece = table[offset:offset+size]
    if (piece[:9]!=b'\x02\x10'+bytes(7) or piece[13:]!=struct.pack('<HIH',0,first,0)
            or not length<=struct.unpack_from('<I',piece,9)[0]<=(end-first)//2):
        raise Review('structure')
    return word[first:first+length*2].decode('utf-16-le')


def read_doc(data):
    # No office suite, scripts, external links or embedded objects. Invoked only in the bounded parser.
    if len(data)>4_000_000:
        raise Review('size')
    try:
        import olefile
    except ImportError as exc:
        raise Review('reader') from exc
    with olefile.OleFileIO(io.BytesIO(data),raise_defects=olefile.DEFECT_INCORRECT) as ole:
        if any(len(path)!=1 for path in ole.listdir()):
            raise Review('structure')
        if not ole.exists('WordDocument') or not ole.exists('0Table'):
            raise Review('format')
        return single_piece(ole.openstream('WordDocument').read(),ole.openstream('0Table').read())
