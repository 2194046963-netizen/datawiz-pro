"use client";
import React, { useState, useRef, useEffect } from 'react';
import { Layout, Table, Input, Button, Upload, Card, message, Spin, Empty } from 'antd';
import { UploadOutlined, SendOutlined, BarChartOutlined, SaveOutlined, CalculatorOutlined } from '@ant-design/icons';
import axios from 'axios';

const { Header, Content, Sider } = Layout;
const { TextArea } = Input;

// 🔥 已替换为你提供的 Render 线上地址
const API_URL = "https://datawiz-backend-xv8q.onrender.com";

export default function DataWiz() {
  const [data, setData] = useState<any[]>([]);
  const [columns, setColumns] = useState<any[]>([]);
  const [filename, setFilename] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [inputText, setInputText] = useState("");
  const chatEndRef = useRef<null | HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  const handleUpload = async (info: any) => {
    const formData = new FormData();
    formData.append('file', info.file);

    try {
      setLoading(true);
      const res = await axios.post(`${API_URL}/upload`, formData);
      
      if (res.data.status === 'ok') {
        setFilename(res.data.file_id);
        setColumns(res.data.columns);
        setData(res.data.data);
        message.success("✅ 数据加载成功！");
      } else {
        message.error(`上传失败: ${res.data.msg}`);
      }
    } catch (error) {
      message.error("连接后端失败，请等待 Render 唤醒（首次访问可能慢）");
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (text: string) => {
    if (!text) return;
    if (!filename) return message.warning("请先上传表格");
    
    setInputText("");
    const newHistory = [...chatHistory, { role: 'user', content: text }];
    setChatHistory(newHistory);
    setLoading(true);

    try {
      const res = await axios.post(`${API_URL}/chat`, { query: text, file_id: filename });
      
      setChatHistory([...newHistory, { 
        role: 'ai', 
        content: res.data.text,
        image: res.data.image,
        table: res.data.table,
        ext: res.data.ext
      }]);
    } catch (error) {
      message.error("AI 响应超时，请重试");
    } finally {
      setLoading(false);
    }
  };

  const quickAction = (action: string) => {
    let prompt = "";
    if (action === 'bar') prompt = "画一个条形图，X轴为文本列，Y轴为数值列";
    if (action === 'line') prompt = "画一个折线图，展示趋势";
    if (action === 'clean') prompt = "删除重复行并填充空值";
    if (action === 'calc') prompt = "对数值列进行描述性统计";
    handleSend(prompt);
  };

  return (
    <Layout style={{ height: '100vh' }}>
      <Header style={{ background: '#fff', borderBottom: '1px solid #f0f0f0', display: 'flex', alignItems: 'center', padding: '0 20px', height: 60 }}>
        <span style={{ fontSize: '20px', fontWeight: 'bold', color: '#1890ff', marginRight: 10 }}>📊 DataWiz Pro</span>
        {filename && <span style={{ marginLeft: 'auto', background: '#e6f7ff', padding: '4px 12px', borderRadius: 4, color: '#1890ff' }}>📄 {filename}</span>}
      </Header>

      <Layout>
        <Sider width={220} theme="light" style={{ borderRight: '1px solid #f0f0f0', padding: '15px' }}>
          <div style={{ marginBottom: '15px', fontWeight: 'bold', color: '#555' }}>🛠️ 常用工具</div>
          <Button block icon={<BarChartOutlined />} style={{ marginBottom: 10, textAlign: 'left', height: 40 }} onClick={() => quickAction('bar')}>条形图 (对比)</Button>
          <Button block icon={<BarChartOutlined />} style={{ marginBottom: 10, textAlign: 'left', height: 40 }} onClick={() => quickAction('line')}>折线图 (趋势)</Button>
          <Button block icon={<SaveOutlined />} style={{ marginBottom: 10, textAlign: 'left', height: 40 }} onClick={() => quickAction('clean')}>数据清洗</Button>
          <Button block icon={<CalculatorOutlined />} style={{ marginBottom: 10, textAlign: 'left', height: 40 }} onClick={() => quickAction('calc')}>统计分析</Button>
        </Sider>

        <Content style={{ padding: '20px', overflow: 'hidden', background: '#f5f7fa', display: 'flex', flexDirection: 'column' }}>
          <Card 
            style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }} 
            styles={{ body: { flex: 1, overflow: 'auto', padding: 0 } }} 
          >
            {data.length > 0 ? (
              <Table dataSource={data} columns={columns} pagination={{ pageSize: 50 }} size="middle" scroll={{ y: 'calc(100vh - 200px)' }} bordered sticky rowKey="key" />
            ) : (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', flexDirection: 'column' }}>
                <Empty description="暂无数据" />
                <Upload customRequest={handleUpload} showUploadList={false}>
                  <Button type="primary" icon={<UploadOutlined />} size="large" style={{ marginTop: 20 }}>上传 Excel/CSV</Button>
                </Upload>
              </div>
            )}
          </Card>
        </Content>

        <Sider width={400} theme="light" style={{ borderLeft: '1px solid #f0f0f0', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '15px', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>🤖 AI 助手</div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '20px', background: '#fff' }}>
            {chatHistory.map((msg, idx) => (
              <div key={idx} style={{ marginBottom: '20px', textAlign: msg.role === 'user' ? 'right' : 'left' }}>
                <div style={{ display: 'inline-block', maxWidth: '90%', textAlign: 'left' }}>
                  <div style={{ padding: '12px 16px', borderRadius: '12px', background: msg.role === 'user' ? '#1890ff' : '#f4f6f8', color: msg.role === 'user' ? '#fff' : '#333', whiteSpace: 'pre-wrap' }}>
                    {msg.content}
                  </div>
                  {msg.image && (
                    <div style={{ marginTop: 10 }}>
                        <img src={`data:image/png;base64,${msg.image}`} style={{ maxWidth: '100%', borderRadius: 8, border: '1px solid #eee' }} />
                        <a href={`data:image/png;base64,${msg.image}`} download="chart.png" style={{ display: 'block', marginTop: 5, fontSize: 12, color: '#1890ff' }}>🖼️ 下载图片</a>
                    </div>
                  )}
                  {msg.table && (
                    <div style={{ marginTop: 10 }}>
                      <a href={`data:application/octet-stream;base64,${msg.table}`} download={`result${msg.ext}`} style={{ display: 'inline-block', padding: '8px 15px', background: '#e6f7ff', color: '#1890ff', borderRadius: '6px', textDecoration: 'none' }}>📥 下载结果</a>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {loading && <div style={{ textAlign: 'center', color: '#999', marginTop: 20 }}><Spin /></div>}
            <div ref={chatEndRef} />
          </div>
          <div style={{ padding: '20px', borderTop: '1px solid #f0f0f0' }}>
            <div style={{ display: 'flex', gap: '10px' }}>
              <TextArea value={inputText} onChange={e => setInputText(e.target.value)} placeholder="输入需求..." autoSize={{ minRows: 1, maxRows: 4 }} onPressEnter={(e) => { if (!e.shiftKey) { e.preventDefault(); handleSend(inputText); } }} style={{ borderRadius: 8 }} />
              <Button type="primary" shape="circle" icon={<SendOutlined />} size="large" onClick={() => handleSend(inputText)} />
            </div>
          </div>
        </Sider>
      </Layout>
    </Layout>
  );
}
