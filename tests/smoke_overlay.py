"""
Smoke test for Goal 4: Desktop AI Assistant Companion Mode.
"""
import asyncio
import json
import urllib.error
import urllib.request


def _post_json(url: str, payload: dict) -> tuple[int, dict]:
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        return resp.status, json.loads(resp.read().decode("utf-8"))


def test_speak_endpoint():
    """Test /api/speak endpoint broadcasts to overlay clients."""
    payload = {
        "audio_url": "https://example.com/test.mp3",
        "emotion": "happy",
        "text": "Hello world!",
    }
    status, data = _post_json("http://localhost:8000/api/speak", payload)
    assert status == 200, f"Expected 200, got {status}"
    assert data.get("status") == "ok"
    assert isinstance(data.get("connected_clients"), int)
    print(f"✓ /api/speak responded (connected_clients: {data['connected_clients']})")


def test_speak_minimal():
    """Test /api/speak with minimal payload."""
    status, data = _post_json("http://localhost:8000/api/speak", {"emotion": "neutral"})
    assert status == 200
    assert data.get("status") == "ok"
    print("✓ /api/speak minimal payload accepted")


def test_speak_direct():
    """Fallback: invoke the FastAPI handler directly when backend server is not running."""
    from app.main import SpeakRequest, api_speak

    res1 = asyncio.run(api_speak(SpeakRequest(audio_url="https://example.com/test.mp3", emotion="happy", text="Hi")))
    assert res1["status"] == "ok" and isinstance(res1["connected_clients"], int)
    res2 = asyncio.run(api_speak(SpeakRequest(emotion="neutral")))
    assert res2["status"] == "ok"
    print(f"✓ api_speak direct check passed (connected_clients: {res1['connected_clients']})")


if __name__ == "__main__":
    try:
        test_speak_endpoint()
        test_speak_minimal()
        print("\n✅ All Goal 4 smoke tests passed (live server)")
    except urllib.error.URLError:
        test_speak_direct()
        print("\n✅ All Goal 4 smoke tests passed (direct handler)")
