import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { Button, Space, Upload, message, Tooltip, Divider } from 'antd';
import { 
  BoldOutlined, ItalicOutlined, CodeOutlined, UploadOutlined, 
  OrderedListOutlined, UnorderedListOutlined, UndoOutlined, RedoOutlined 
} from '@ant-design/icons';
import { useEffect, useState } from 'react';
import api from '../services/api';

interface Props {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

export default function RichTextEditor({ value, onChange, placeholder }: Props) {
  const [isFocused, setIsFocused] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit, 
      Image, 
      Placeholder.configure({ 
        placeholder: placeholder || 'Write a detailed description...' 
      })
    ],
    content: value,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
    onFocus: () => setIsFocused(true),
    onBlur: () => setIsFocused(false),
  });

  // Sync internal editor content with external value updates (Senior React developer best practice)
  useEffect(() => {
    if (editor && editor.getHTML() !== value) {
      editor.commands.setContent(value);
    }
  }, [value, editor]);

  if (!editor) return null;

  const addImage = async (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    const hide = message.loading('Uploading asset to secure store...', 0);
    try {
      const res = await api.post('/upload-image', formData);
      editor.chain().focus().setImage({ src: res.data.url }).run();
      message.success('Asset uploaded successfully!');
    } catch {
      message.error('Asset upload failed.');
    } finally {
      hide();
    }
  };

  const btnStyle = (active: boolean) => ({
    borderRadius: 6,
    background: active ? '#6366f1' : 'transparent',
    color: active ? '#fff' : '#475569',
    borderColor: active ? '#6366f1' : '#e2e8f0',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    boxShadow: active ? '0 2px 6px rgba(99, 102, 241, 0.2)' : 'none',
  });

  return (
    <div 
      style={{ 
        border: isFocused ? '1px solid #6366f1' : '1px solid #cbd5e1', 
        borderRadius: 10, 
        padding: '10px',
        background: '#fff',
        transition: 'all 0.2s ease-in-out',
        boxShadow: isFocused ? '0 0 0 3px rgba(99, 102, 241, 0.12)' : '0 1px 3px rgba(0,0,0,0.02)',
      }}
    >
      <div 
        style={{ 
          background: '#f8fafc', 
          padding: '6px 8px', 
          borderRadius: 8, 
          border: '1px solid #e2e8f0',
          marginBottom: 8,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6
        }}
      >
        <Space size={4} wrap>
          <Tooltip title="Bold (Ctrl+B)">
            <Button 
              size="small" 
              icon={<BoldOutlined />} 
              onClick={() => editor.chain().focus().toggleBold().run()} 
              style={btnStyle(editor.isActive('bold'))}
            />
          </Tooltip>
          <Tooltip title="Italic (Ctrl+I)">
            <Button 
              size="small" 
              icon={<ItalicOutlined />} 
              onClick={() => editor.chain().focus().toggleItalic().run()} 
              style={btnStyle(editor.isActive('italic'))}
            />
          </Tooltip>
          <Tooltip title="Code Block">
            <Button 
              size="small" 
              icon={<CodeOutlined />} 
              onClick={() => editor.chain().focus().toggleCodeBlock().run()} 
              style={btnStyle(editor.isActive('codeBlock'))}
            />
          </Tooltip>

          <Divider type="vertical" style={{ borderColor: '#cbd5e1', height: 16 }} />

          <Tooltip title="Bullet List">
            <Button 
              size="small" 
              icon={<UnorderedListOutlined />} 
              onClick={() => editor.chain().focus().toggleBulletList().run()} 
              style={btnStyle(editor.isActive('bulletList'))}
            />
          </Tooltip>
          <Tooltip title="Numbered List">
            <Button 
              size="small" 
              icon={<OrderedListOutlined />} 
              onClick={() => editor.chain().focus().toggleOrderedList().run()} 
              style={btnStyle(editor.isActive('orderedList'))}
            />
          </Tooltip>

          <Divider type="vertical" style={{ borderColor: '#cbd5e1', height: 16 }} />

          <Tooltip title="Heading 1">
            <Button 
              size="small" 
              onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} 
              style={btnStyle(editor.isActive('heading', { level: 1 }))}
            >
              <b>H1</b>
            </Button>
          </Tooltip>
          <Tooltip title="Heading 2">
            <Button 
              size="small" 
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} 
              style={btnStyle(editor.isActive('heading', { level: 2 }))}
            >
              <b>H2</b>
            </Button>
          </Tooltip>

          <Divider type="vertical" style={{ borderColor: '#cbd5e1', height: 16 }} />

          <Upload accept="image/*" showUploadList={false} customRequest={({ file }) => addImage(file as File)}>
            <Tooltip title="Insert Image Asset">
              <Button size="small" icon={<UploadOutlined />} style={btnStyle(false)}>Image</Button>
            </Tooltip>
          </Upload>
        </Space>

        <Space size={4}>
          <Tooltip title="Undo (Ctrl+Z)">
            <Button 
              size="small" 
              icon={<UndoOutlined />} 
              onClick={() => editor.chain().focus().undo().run()} 
              disabled={!editor.can().undo()}
              style={{ borderRadius: 6 }}
            />
          </Tooltip>
          <Tooltip title="Redo (Ctrl+Y)">
            <Button 
              size="small" 
              icon={<RedoOutlined />} 
              onClick={() => editor.chain().focus().redo().run()} 
              disabled={!editor.can().redo()}
              style={{ borderRadius: 6 }}
            />
          </Tooltip>
        </Space>
      </div>

      <div style={{ padding: '4px 6px' }}>
        <EditorContent 
          editor={editor} 
          style={{ 
            minHeight: 180, 
            outline: 'none',
            fontSize: '14px',
            lineHeight: 1.6,
            color: '#1e293b'
          }} 
        />
      </div>
    </div>
  );
}
