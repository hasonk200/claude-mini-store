#!/usr/bin/env python3
"""Compare candidate manual views to this PR's exact base, offline."""
import asyncio, io, os, shutil, subprocess, tarfile, tempfile
from pathlib import Path
import browser_checks as bc
from manual_parity import render, CLOCK, Image, ImageChops
from playwright.async_api import async_playwright
BASE='c7faec93090eb9c49be7842849d1b5c2aa046809'

async def go():
    original=bc.APP;cases=[]
    with tempfile.TemporaryDirectory(prefix="quota-parity-baseline-") as tmp:
        arr=subprocess.check_output(["git","archive",BASE,"quota-tracker"],cwd=bc.APP.parent)
        with tarfile.open(fileobj=io.BytesIO(arr),mode="r:") as archive:archive.extractall(tmp,filter="data")
        bc.APP=Path(tmp)/"quota-tracker"
        with bc.serve() as before:
            bc.APP=original
            with bc.serve() as after:
                seed=bc.fixture()
                for t in seed["trackers"]:t["weekDay"]=1;t["logs"][0]["t"]=int(CLOCK.timestamp()*1000)-24*3600*1000
                async with async_playwright() as pl:
                    b=await pl.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'),headless=True)
                    for w,h in bc.VIEWPORTS:
                        for theme in ("light","dark"):
                            (old,a),(new,n)=await asyncio.gather(render(b,before,w,h,theme,seed),render(b,after,w,h,theme,seed))
                            for mode in old:
                                tree=a[mode].replace(before,"ORIGIN")==n[mode].replace(after,"ORIGIN")
                                dif=ImageChops.difference(Image.open(io.BytesIO(old[mode])).convert("RGB"),Image.open(io.BytesIO(new[mode])).convert("RGB"))
                                bbox=dif.getbbox();cases.append([w,h,theme,mode,tree,bbox])
                                print(cases[-1],flush=True)
                    await b.close()
    assert all(x[-2] and x[-1] is None for x in cases)
    print("Manual base parity: 12/12 pixel + ARIA snapshots identical",flush=True)
if __name__=='__main__':asyncio.run(go())
