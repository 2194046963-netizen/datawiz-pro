import os
import pandas as pd
import matplotlib
matplotlib.use('Agg') # 1. 强制后台绘图
import matplotlib.pyplot as plt
import io
import base64
import sys
from typing import TypedDict, List, Optional
from langchain_openai import ChatOpenAI
from langchain_core.messages import BaseMessage, HumanMessage, AIMessage, SystemMessage
from langgraph.graph import StateGraph, END

# ⚠️ 填入你的 Key
DEEPSEEK_KEY = "sk-lnhtdyouwvoatwarxaiajcrjbhycyccbtuaaudpxzjyywhqz"

if "你的密钥" in DEEPSEEK_KEY:
    print("❌ 错误：请先在 agent_core.py 填入 Key！")

llm = ChatOpenAI(
    model="deepseek-ai/DeepSeek-V3", 
    openai_api_key=DEEPSEEK_KEY,
    openai_api_base="https://api.siliconflow.cn/v1",
    temperature=0.1
)

class AgentState(TypedDict):
    messages: List[BaseMessage]
    code: str
    retry_count: int
    error: Optional[str]
    result_output: str
    result_image: Optional[str] 
    result_file_bytes: Optional[bytes]
    result_file_ext: Optional[str]
    file_bytes: Optional[bytes] 
    file_ext: Optional[str]

def code_generator(state: AgentState):
    messages = state["messages"]
    if state.get("error"):
        messages.append(HumanMessage(content=f"❌ 上次运行报错: {state['error']}，请修复代码。"))
        
    try:
        response = llm.invoke(messages)
        content = response.content
        code = content
        if "```python" in content:
            code = content.split("```python")[1].split("```")[0]
        elif "```" in content:
            code = content.split("```")[1].split("```")[0]
        return {"messages": messages + [AIMessage(content=content)], "code": code.strip(), "retry_count": 0, "error": None}
    except Exception as e:
        return {"error": str(e)}

def local_executor(state: AgentState):
    code = state["code"]
    
    # 2. 劫持 plt.show，防止图表丢失
    def no_op(*args, **kwargs): pass
    original_show = plt.show
    plt.show = no_op
    
    exec_globals = {"plt": plt, "pd": pd}
    output_log = io.StringIO()
    sys_stdout = sys.stdout
    sys.stdout = output_log
    
    img_b64 = None
    res_bytes = None
    res_ext = ".csv"
    err = None

    try:
        # 加载数据
        if state.get("file_bytes"):
            data_io = io.BytesIO(state["file_bytes"])
            ext = state.get("file_ext", ".csv")
            if "csv" in ext.lower():
                df = pd.read_csv(data_io)
                res_ext = ".csv"
            else:
                df = pd.read_excel(data_io)
                res_ext = ".xlsx"
            exec_globals["df"] = df
            exec_globals["result_df"] = df

        # 3. 字体设置 (防乱码)
        plt.clf()
        plt.close('all')
        plt.rcParams['font.sans-serif'] = ['SimHei', 'Microsoft YaHei', 'Arial Unicode MS', 'DejaVu Sans']
        plt.rcParams['axes.unicode_minus'] = False
        
        # 4. 执行代码
        exec(code, exec_globals)
        
        # 5. 🔥 强力抓图：只要有图就抓，不管有没有 show
        fig = plt.gcf()
        if fig and fig.get_axes():
            buf = io.BytesIO()
            fig.savefig(buf, format='png', bbox_inches='tight', dpi=100)
            buf.seek(0)
            img_b64 = base64.b64encode(buf.read()).decode('utf-8')
            plt.close('all')
            
        # 6. 抓表
        if "result_df" in exec_globals:
            final_df = exec_globals["result_df"]
            buf = io.BytesIO()
            if res_ext == ".xlsx":
                final_df.to_excel(buf, index=False)
            else:
                final_df.to_csv(buf, index=False)
            res_bytes = buf.getvalue()

    except Exception as e:
        err = f"Python运行错误: {str(e)}"
    finally:
        sys.stdout = sys_stdout
        plt.show = original_show

    return {
        "result_output": output_log.getvalue(),
        "result_image": img_b64,
        "result_file_bytes": res_bytes,
        "result_file_ext": res_ext,
        "error": err
    }

workflow = StateGraph(AgentState)
workflow.add_node("gen", code_generator)
workflow.add_node("exe", local_executor)
workflow.set_entry_point("gen")
workflow.add_edge("gen", "exe")

# 增加重试机制
def should_continue(state):
    if state.get("error") and state.get("retry_count", 0) < 2:
        return "gen" # 有错就重试生成代码
    return END

workflow.add_conditional_edges("exe", should_continue)
app_graph = workflow.compile()

def run_analysis_agent(user_query, uploaded_file=None):
    f_bytes = None
    f_ext = ".csv"
    if uploaded_file:
        f_bytes = uploaded_file.getvalue()
        if hasattr(uploaded_file, 'name'):
            f_ext = ".csv" if str(uploaded_file.name).endswith("csv") else ".xlsx"

    # 🔥 强化的 Prompt，让 AI 更听话
    prompt = """
    你是一个 Python 数据分析师。数据已加载到变量 `df`。
    1. 请直接用 `plt.plot` 或 `df.plot` 画图，不要用 `plt.show()`。
    2. 如果画条形图，X轴必须是字符串。
    3. 遇到中文乱码不要慌，字体已经配置好了。
    """
    inputs = {
        "messages": [SystemMessage(content=prompt), HumanMessage(content=user_query)],
        "file_bytes": f_bytes,
        "file_ext": f_ext,
        "retry_count": 0
    }
    return app_graph.invoke(inputs)
