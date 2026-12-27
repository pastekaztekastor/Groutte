"""demander-nom.py SERVEUR NOM ADRESSE : ce serveur DNS répond-il ADRESSE pour NOM ? (dig n'est pas sur tous les PC)"""
import socket
import struct
import sys

serveur, nom, adresse = sys.argv[1:4]
question = b"".join(bytes([len(p)]) + p.encode() for p in nom.split(".")) + b"\0" + struct.pack(">HH", 1, 1)
with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
    s.settimeout(3)
    s.sendto(struct.pack(">6H", 4242, 0x100, 1, 0, 0, 0) + question, (serveur, int(sys.argv[4]) if len(sys.argv) > 4 else 53))
    reponse = s.recv(512)
sys.exit(0 if reponse[-4:] == socket.inet_aton(adresse) else 1)
