"""Publishing must tag every script with the version, or browsers mix old and new code."""

import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_every_script_import_gets_the_version_tag(tmp_path):
    workflow = (ROOT / ".github" / "workflows" / "deploy.yml").read_text()
    command = next(line.strip() for line in workflow.splitlines() if "sed -i" in line and "site/js/*.js" in line)
    script = re.search(r'"(.*)" site/js', command).group(1).replace('\\"', '"').replace("${VERSION}", "abc123")
    for source in (ROOT / "site" / "js").glob("*.js"):
        out = subprocess.run(["sed", "-E", script, str(source)], capture_output=True, text=True, check=True).stdout
        untagged = re.findall(r'(?:from |import\()"\./[^"?]+\.js"', out)
        assert untagged == [], f"{source.name}: {untagged}"
        assert out.count("?v=abc123") == len(re.findall(r'(?:from |import\()"\./[^"]+\.js"', source.read_text()))
