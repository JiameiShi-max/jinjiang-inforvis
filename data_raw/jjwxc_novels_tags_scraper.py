"""
晋江小说标签爬虫 v3 - 针对 jjwxc_novels.xlsx
新增：Chrome崩溃自动重启 + 每500本主动重启防内存泄漏
"""

import pandas as pd
import time
import re
import os
from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.common.exceptions import InvalidSessionIdException, WebDriverException
from webdriver_manager.chrome import ChromeDriverManager

# ============================================================
# 配置
# ============================================================

INPUT_FILE = "jjwxc_novels.xlsx"
OUTPUT_FILE = "jjwxc_novels_with_tags.xlsx"
CHECKPOINT_CSV = "jjwxc_novels_tags_checkpoint.csv"

# 你的 Cookie（如过期请更新）
COOKIE = "testcookie=yes; Hm_lvt_bc3b748c21fe5cf393d26c12b2c38d99=1776845506; HMACCOUNT=D33436443D437497; timeOffset_o=-690.39990234375; smidV2=20260422161145d4413c71e24c926ef4c41981c0ea49d6001ad82965576de60; token=Njg5Njg4Nzd8YmE3ZjQwOGU1MTY1MGI5NjA1YmZlMTNkMGY1NDFjNjh8fHx8MjU5MjAwMHwxfHx85pmL5rGf55So5oi3fDF8ampyZWFkZXJ8MXwwfHx8Njg5Njg4NzctMDA%3D; JJSESS=%7B%22sidkey%22%3A%22NfP7Tqr2iUjDahkMpOl86FVZ9m5RzHGebCgcEtwAQ%22%7D; bbsnicknameAndsign=2%257E%2529%2524%25E5%25BD%2592%25E6%259C%259F; bbstoken=Njg5Njg4NzdfMF85OTlmNTEzYjA2ZWE0NDFlN2RmODNmNzViMTkxNGRiOF8xX19fMQ%3D%3D"

BASE_URL = "https://www.jjwxc.net"
SAVE_EVERY = 50      # 每隔多少本保存 checkpoint
RESTART_EVERY = 500  # 每隔多少本主动重启 Chrome（防内存泄漏）
DELAY = 1.2          # 每本间隔（秒）

# ============================================================
# 浏览器管理
# ============================================================

_headless_mode = False  # 全局记录headless设置，重启时保持一致

def init_driver(headless=False):
    global _headless_mode
    _headless_mode = headless

    options = webdriver.ChromeOptions()
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    # 限制内存使用，减少崩溃概率
    options.add_argument("--memory-pressure-off")
    options.add_argument("--max_old_space_size=512")
    if headless:
        options.add_argument("--headless")

    driver = webdriver.Chrome(
        service=Service(ChromeDriverManager().install()),
        options=options
    )

    driver.get(BASE_URL)
    time.sleep(2)

    for c in COOKIE.split("; "):
        if "=" in c:
            n, v = c.split("=", 1)
            try:
                driver.add_cookie({"name": n.strip(), "value": v.strip(), "domain": ".jjwxc.net"})
            except Exception:
                pass

    driver.refresh()
    time.sleep(2)
    print("✅ 浏览器初始化完成\n")
    return driver


def safe_quit(driver):
    """安全关闭浏览器，忽略已崩溃的情况"""
    try:
        driver.quit()
    except Exception:
        pass


def restart_driver(driver):
    """关闭旧浏览器，重新启动一个新的"""
    print("🔄 正在重启浏览器...")
    safe_quit(driver)
    time.sleep(3)
    new_driver = init_driver(headless=_headless_mode)
    return new_driver


# ============================================================
# 抓取单本书的标签 + 简介
# ============================================================

def scrape_novel_tags(driver, novel_id):
    url = f"{BASE_URL}/onebook.php?novelid={novel_id}"
    try:
        driver.get(url)
        time.sleep(DELAY)

        tags = []

        for sel in [
            "span.smallreadbody a[href*='bq=']",
            "div.smallreadbody a[href*='bq=']",
            "td.readtd a[href*='bq=']",
            "a[href*='bq=']",
        ]:
            els = driver.find_elements(By.CSS_SELECTOR, sel)
            for el in els:
                t = el.text.strip()
                if t and t not in tags:
                    tags.append(t)
            if tags:
                break

        if not tags:
            try:
                body_text = driver.find_element(By.TAG_NAME, "body").text
                m = re.search(r"内容标签[：:]([^\n]+)", body_text)
                if m:
                    tags = [t.strip() for t in re.split(r"[\s　]+", m.group(1)) if t.strip()]
            except Exception:
                pass

        intro = ""
        try:
            body_text = driver.find_element(By.TAG_NAME, "body").text
            m = re.search(r"一句话简介[：:]([^\n]+)", body_text)
            if m:
                intro = m.group(1).strip()
        except Exception:
            pass

        return "，".join(tags), len(tags), intro

    except (InvalidSessionIdException, WebDriverException) as e:
        # 把 session 异常往上抛，由主循环处理重启
        raise
    except Exception as e:
        print(f"    ⚠️ novel_id={novel_id} 其他错误: {e}")
        return "", 0, ""


# ============================================================
# 主流程
# ============================================================

def main(headless=False):
    df = pd.read_excel(INPUT_FILE)
    print(f"📚 读取 {INPUT_FILE}：共 {len(df)} 行\n")

    done_ids = set()
    checkpoint_rows = []
    if os.path.exists(CHECKPOINT_CSV):
        cp = pd.read_csv(CHECKPOINT_CSV)
        done_ids = set(cp["novel_id"].tolist())
        checkpoint_rows = cp.to_dict("records")
        print(f"🔄 检测到断点文件，已完成 {len(done_ids)} 本，继续上次进度...\n")

    todo = df[~df["novel_id"].isin(done_ids)].copy().reset_index(drop=True)
    print(f"⏳ 剩余待抓取：{len(todo)} 本\n")

    if len(todo) == 0:
        print("✅ 全部已完成！合并输出...")
    else:
        driver = init_driver(headless=headless)
        books_since_restart = 0

        i = 0
        while i < len(todo):
            row = todo.iloc[i]
            novel_id = int(row["novel_id"])
            title = row["title"]
            print(f"  [{i+1}/{len(todo)}] {title} (id={novel_id})")

            # 主动定期重启（防内存泄漏导致崩溃）
            if books_since_restart >= RESTART_EVERY:
                print(f"\n🔁 已连续运行 {RESTART_EVERY} 本，主动重启浏览器释放内存...\n")
                driver = restart_driver(driver)
                books_since_restart = 0

            try:
                tags_str, tag_count, intro = scrape_novel_tags(driver, novel_id)
                print(f"    → 标签: {tags_str[:60]}{'...' if len(tags_str)>60 else ''} ({tag_count}个)")

                checkpoint_rows.append({
                    "novel_id": novel_id,
                    "tags": tags_str,
                    "tag_count": tag_count,
                    "intro": intro,
                })
                books_since_restart += 1
                i += 1  # 成功才前进

            except (InvalidSessionIdException, WebDriverException) as e:
                print(f"    💥 Chrome 崩溃（{type(e).__name__}），自动重启后重试...")
                # 先保存已有进度
                pd.DataFrame(checkpoint_rows).to_csv(CHECKPOINT_CSV, index=False, encoding="utf-8-sig")
                driver = restart_driver(driver)
                books_since_restart = 0
                # 不增加 i，重试当前这本

            # 定期保存 checkpoint
            if i > 0 and i % SAVE_EVERY == 0:
                pd.DataFrame(checkpoint_rows).to_csv(CHECKPOINT_CSV, index=False, encoding="utf-8-sig")
                print(f"    💾 已保存 checkpoint ({len(checkpoint_rows)} 本)")

        safe_quit(driver)

        pd.DataFrame(checkpoint_rows).to_csv(CHECKPOINT_CSV, index=False, encoding="utf-8-sig")
        print(f"\n💾 Checkpoint 保存完毕：{CHECKPOINT_CSV}")

    # 合并到原始 xlsx
    cp_df = pd.read_csv(CHECKPOINT_CSV)
    merged = df.merge(cp_df[["novel_id", "tags", "tag_count", "intro"]], on="novel_id", how="left")
    merged.to_excel(OUTPUT_FILE, index=False)
    print(f"\n✅ 完成！输出文件：{OUTPUT_FILE}")
    print(f"   总行数: {len(merged)}，有标签的行数: {merged['tags'].notna().sum()}")
    print(merged[["title", "tags", "tag_count"]].head(10).to_string())


if __name__ == "__main__":
    main(headless=False)
