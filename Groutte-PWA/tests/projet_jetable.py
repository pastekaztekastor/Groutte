"""Le projet jetable des tests : une copie de l'appli dans un dossier temporaire, jamais sur data/.

À importer avant tout module du serveur, qui calcule ses chemins (data/, reglages/) une seule fois, à l'import. Les
fichiers de tests tournent dans le même processus : ils partagent donc ce dossier, et chacun y pose ses données.
"""
import atexit
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

APPLI = Path(__file__).resolve().parent.parent
SOCLE = APPLI / "socle" / "serveur"
if not SOCLE.is_dir():
    raise unittest.SkipTest("le socle est absent : git submodule update --init Groutte-PWA/socle")

RACINE = Path(tempfile.mkdtemp(prefix="groutte-tests-"))
atexit.register(shutil.rmtree, RACINE, True)
for dossier in ("reglages", "serveur", "static"):
    shutil.copytree(APPLI / dossier, RACINE / dossier)
os.environ["APPLI_RACINE"] = str(RACINE)
sys.path[:0] = [str(SOCLE), str(RACINE / "serveur")]
