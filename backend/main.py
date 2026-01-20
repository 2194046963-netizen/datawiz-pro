from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import pandas as pd
import io
import base64
from agent_core import run_analysis_agent

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

GLOBAL_DB = {}

class ChatReq(BaseModel):
    query: str
    file_id: str

@app.post("/upload")
async def upload(file: UploadFile = File(...)):
    content = await file.read()
    file_id = file.filename
    GLOBAL_DB[file_id] = content
    
    try:
        if file_id.lower().endswith('.csv'):
            df = pd.read_csv(io.BytesIO(content))
        else:
            df = pd.read_excel(io.BytesIO(content), engine='openpyxl')
        
        # 1. 构造表头
        columns = [{"title": c, "dataIndex": c, "key": c} for c in df.columns]
        
        # 2. 构造数据
        raw_data = df.head(50).fillna("").to_dict(orient="records")
        
        # 3. 🔥 核心修复：给每一行加一个唯一的 key
        data = []
        for index, row in enumerate(raw_data):
            row['key'] = str(index) # 必须是字符串或数字
            data.append(row)
            
        return {"status": "ok", "file_id": file_id, "columns": columns, "data": data}
        
    except Exception as e:
        print(f"❌ 报错: {e}")
        return {"status": "error", "msg": str(e)}

@app.post("/chat")
async def chat(req: ChatReq):
    file_content = GLOBAL_DB.get(req.file_id)
    if not file_content: return {"text": "❌ 文件不存在"}

    class MockFile:
        def getvalue(self): return file_content
        @property
        def name(self): return req.file_id

    try:
        res = run_analysis_agent(req.query, MockFile())
        return {
            "text": res.get("result_output", "完成"),
            "image": res.get("result_image"),
            "table": base64.b64encode(res["result_file_bytes"]).decode() if res.get("result_file_bytes") else None,
            "ext": res.get("result_file_ext", ".csv")
        }
    except Exception as e:
        return {"text": f"Error: {str(e)}"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
