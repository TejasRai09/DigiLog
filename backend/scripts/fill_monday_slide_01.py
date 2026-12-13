"""Monday Review — slide 01 (title / week banner)."""
from monday_pptx_common import update_week_banner


def fill(slide, data):
    update_week_banner(slide, data.get("weekLabel") or "")
