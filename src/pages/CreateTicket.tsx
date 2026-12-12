import { useState, useEffect } from 'react';
import { Form, Input, Button, Select, Upload, notification, Card } from 'antd';
import { UploadOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import RichTextEditor from '../components/RichTextEditor';
import api from '../services/api';

export default function CreateTicket() {
  const [form] = Form.useForm();
  const [fileList, setFileList] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/admin/departments').then(res => {
      setDepartments(Array.isArray(res.data) ? res.data : []);
    }).catch(err => console.error(err));
  }, []);

  const onFinish = async (values: any) => {
    const formData = new FormData();
    formData.append('title', values.title);
    formData.append('description', values.description);
    formData.append('chosenDeptId', values.department);
    formData.append('priority', values.priority);
    if (values.otAssetTag) formData.append('otAssetTag', values.otAssetTag);
    
    fileList.forEach(file => {
      formData.append('files', file.originFileObj);
    });

    try {
      await api.post('/tickets', formData);
      notification.success({ message: 'Success', description: 'Ticket submitted successfully!' });
      navigate('/my-tickets');
    } catch (err) {
      notification.error({ message: 'Error', description: 'Failed to create ticket' });
    }
  };

  return (
    <div style={{ padding: 24, maxWidth: 800, margin: '0 auto' }}>
      <Card title="Create New Ticket">
        <Form form={form} layout="vertical" onFinish={onFinish} initialValues={{ priority: 'MEDIUM', department: 'general' }}>
          <Form.Item label="Title" name="title" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label="Department" name="department" rules={[{ required: true }]}>
            <Select>
              {departments.map(d => <Select.Option key={d.id} value={d.id}>{d.name}</Select.Option>)}
            </Select>
          </Form.Item>
          <Form.Item label="Priority" name="priority">
            <Select>
              <Select.Option value="LOW">Low</Select.Option>
              <Select.Option value="MEDIUM">Medium</Select.Option>
              <Select.Option value="HIGH">High</Select.Option>
              <Select.Option value="CRITICAL">Critical</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item label="OT Asset Tag (Optional)" name="otAssetTag">
            <Input />
          </Form.Item>
          <Form.Item label="Description" name="description" rules={[{ required: true }]}>
            <RichTextEditor value="" onChange={(html) => form.setFieldsValue({ description: html })} />
          </Form.Item>
          <Form.Item label="Attachments">
            <Upload
              beforeUpload={() => false}
              fileList={fileList}
              onChange={({ fileList }) => setFileList(fileList)}
              multiple
            >
              <Button icon={<UploadOutlined />}>Select Files</Button>
            </Upload>
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit">Submit Ticket</Button>
            <Button type="link" onClick={() => navigate('/my-tickets')}>View My Tickets</Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}
