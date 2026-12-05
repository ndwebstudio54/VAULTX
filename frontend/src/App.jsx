import { useEffect, useState, useRef } from 'react'
import { supabase } from './supabase'
import {
  Upload, Download, Search, Trash2, Pencil,
  File, HardDrive, RefreshCw, Cloud, Sun, Moon,
  Eye, X
} from 'lucide-react'
import './App.css'

export default function App() {
  const [files, setFiles] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [dragActive, setDragActive] = useState(false)

  const fileInputRef = useRef(null)

  const [darkMode, setDarkMode] = useState(
    localStorage.getItem('vaultx-theme') === 'dark'
  )

  useEffect(() => {
    localStorage.setItem('vaultx-theme', darkMode ? 'dark' : 'light')
  }, [darkMode])

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url)
    }
  }, [preview])

  async function loadFiles() {
    setLoading(true)

    const { data, error } = await supabase
      .from('vaultx_files')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      alert(error.message)
    } else {
      setFiles(data || [])
    }

    setLoading(false)
  }

  useEffect(() => {
    loadFiles()
  }, [])

  function createStoragePath(fileName) {
    const extension = fileName.includes('.')
      ? '.' + fileName.split('.').pop().replace(/[^a-zA-Z0-9]/g, '')
      : ''

    return `${crypto.randomUUID()}${extension}`
  }

  // Upload files from button or drag and drop
  async function uploadFiles(fileList, inputElement = null) {
    const selectedFiles = Array.from(fileList || [])

    if (!selectedFiles.length) return

    setUploading(true)

    for (const file of selectedFiles) {
      const path = createStoragePath(file.name)

      const { error: uploadError } = await supabase.storage
        .from('vaultx-files')
        .upload(path, file)

      if (uploadError) {
        alert(`Upload failed: ${uploadError.message}`)
        continue
      }

      const { error: dbError } = await supabase
        .from('vaultx_files')
        .insert({
          file_name: file.name,
          storage_path: path,
          file_size: file.size,
          file_type: file.type
        })

      if (dbError) {
        await supabase.storage.from('vaultx-files').remove([path])
        alert(`File information error: ${dbError.message}`)
      }
    }

    setUploading(false)

    if (inputElement) {
      inputElement.value = ''
    }

    await loadFiles()
  }

  function handleDrop(event) {
    event.preventDefault()
    event.stopPropagation()

    setDragActive(false)

    if (uploading) return

    uploadFiles(event.dataTransfer.files)
  }

  function handleDragOver(event) {
    event.preventDefault()
    event.stopPropagation()

    if (!uploading) {
      setDragActive(true)
    }
  }

  function handleDragLeave(event) {
    if (
      event.relatedTarget &&
      event.currentTarget.contains(event.relatedTarget)
    ) {
      return
    }

    setDragActive(false)
  }

  async function downloadFile(file) {
    const { data, error } = await supabase.storage
      .from('vaultx-files')
      .download(file.storage_path)

    if (error) {
      alert(error.message)
      return
    }

    const url = URL.createObjectURL(data)
    const link = document.createElement('a')

    link.href = url
    link.download = file.file_name

    document.body.appendChild(link)
    link.click()
    link.remove()

    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function getPreviewType(file) {
    const extension = file.file_name.split('.').pop().toLowerCase()
    const type = (file.file_type || '').toLowerCase()

    if (
      type.startsWith('image/') ||
      ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(extension)
    ) return 'image'

    if (type === 'application/pdf' || extension === 'pdf') return 'pdf'

    if (
      type.startsWith('video/') ||
      ['mp4', 'webm', 'ogg', 'mov'].includes(extension)
    ) return 'video'

    if (
      type.startsWith('audio/') ||
      ['mp3', 'wav', 'ogg', 'aac', 'm4a', 'flac'].includes(extension)
    ) return 'audio'

    return 'unsupported'
  }

  async function previewFile(file) {
    setPreview(null)
    setPreviewLoading(true)

    const { data, error } = await supabase.storage
      .from('vaultx-files')
      .download(file.storage_path)

    if (error) {
      alert(`Preview failed: ${error.message}`)
      setPreviewLoading(false)
      return
    }

    const url = URL.createObjectURL(data)

    setPreview({
      file,
      url,
      type: getPreviewType(file)
    })

    setPreviewLoading(false)
  }

  function closePreview() {
    setPreview(null)
  }

  async function renameFile(file) {
    const newName = prompt('Enter the new file name:', file.file_name)

    if (!newName || !newName.trim()) return

    const cleanName = newName.trim()

    if (cleanName === file.file_name) return

    const newPath = createStoragePath(cleanName)

    const { error: moveError } = await supabase.storage
      .from('vaultx-files')
      .move(file.storage_path, newPath)

    if (moveError) {
      alert(`Rename failed: ${moveError.message}`)
      return
    }

    const { error: updateError } = await supabase
      .from('vaultx_files')
      .update({
        file_name: cleanName,
        storage_path: newPath
      })
      .eq('id', file.id)

    if (updateError) {
      alert(updateError.message)
      return
    }

    loadFiles()
  }

  async function deleteFile(file) {
    if (!confirm(`Delete "${file.file_name}" permanently?`)) return

    const { error: storageError } = await supabase.storage
      .from('vaultx-files')
      .remove([file.storage_path])

    if (storageError) {
      alert(storageError.message)
      return
    }

    const { error: dbError } = await supabase
      .from('vaultx_files')
      .delete()
      .eq('id', file.id)

    if (dbError) {
      alert(dbError.message)
      return
    }

    if (preview?.file.id === file.id) {
      closePreview()
    }

    loadFiles()
  }

  const filteredFiles = files.filter(file =>
    file.file_name.toLowerCase().includes(search.toLowerCase())
  )

  function formatSize(bytes) {
    if (!bytes) return '0 B'

    const units = ['B', 'KB', 'MB', 'GB', 'TB']

    const index = Math.min(
      Math.floor(Math.log(bytes) / Math.log(1024)),
      units.length - 1
    )

    return `${(bytes / Math.pow(1024, index)).toFixed(2)} ${units[index]}`
  }

  const totalSize = files.reduce(
    (sum, file) => sum + Number(file.file_size || 0), 0
  )

  return (
    <div
      className={`app ${darkMode ? 'dark' : 'light'}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-icon"><Cloud size={25} /></div>
          <span>Vault<span className="blue">X</span></span>
        </div>

        <div className="side-label">WORKSPACE</div>

        <div className="side-item active">
          <HardDrive size={19} />
          <span>All Files</span>
        </div>

        <div className="sidebar-bottom">
          <Cloud size={20} />
          <div>
            <strong>VaultX Cloud</strong>
            <p>Simple file sharing</p>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h1>All Files</h1>
            <p>Upload, store and share your files.</p>
          </div>

          <div className="top-actions">
            <button
              className="theme-toggle"
              onClick={() => setDarkMode(!darkMode)}
              title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {darkMode ? <Sun size={19} /> : <Moon size={19} />}
              <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
            </button>

            <label className="upload-button">
              <Upload size={18} />
              {uploading ? 'Uploading...' : 'Upload Files'}

              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={event =>
                  uploadFiles(event.target.files, event.target)
                }
                disabled={uploading}
                hidden
              />
            </label>
          </div>
        </header>

        <section className="stats">
          <div className="stat-card">
            <div className="stat-icon"><File /></div>
            <div>
              <p>Total Files</p>
              <h2>{files.length}</h2>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon"><HardDrive /></div>
            <div>
              <p>Total File Size</p>
              <h2>{formatSize(totalSize)}</h2>
            </div>
          </div>
        </section>

        <section className="files-section">
          <div className="files-heading">
            <h2>Your Files</h2>

            <div className="search-box">
              <Search size={18} />
              <input
                placeholder="Search files..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>

            <button className="refresh-button" onClick={loadFiles}>
              <RefreshCw size={17} />
            </button>
          </div>

          {/* DRAG AND DROP ZONE */}
          <div
            className={`drop-zone ${dragActive ? 'drag-active' : ''}`}
            onClick={() => !uploading && fileInputRef.current?.click()}
          >
            <Upload size={32} />

            <h3>
              {uploading ? 'Uploading files...' : 'Drag & Drop Files Here'}
            </h3>

            <p>
              Drop your files anywhere on this page or click here to browse.
            </p>
          </div>

          <div className="file-table">
            <div className="table-header">
              <span>FILE NAME</span>
              <span>SIZE</span>
              <span>DATE ADDED</span>
              <span>ACTIONS</span>
            </div>

            {loading ? (
              <div className="empty">Loading files...</div>
            ) : filteredFiles.length === 0 ? (
              <div className="empty">
                <Cloud size={40} />
                <h3>No files found</h3>
                <p>Upload your first file to VaultX.</p>
              </div>
            ) : (
              filteredFiles.map(file => (
                <div className="file-row" key={file.id}>
                  <div className="file-name">
                    <div className="file-icon">
                      <File size={20} />
                    </div>
                    <span title={file.file_name}>{file.file_name}</span>
                  </div>

                  <span className="file-size">
                    {formatSize(file.file_size)}
                  </span>

                  <span className="file-date">
                    {new Date(file.created_at).toLocaleDateString()}
                  </span>

                  <div className="actions">
                    <button title="Preview" onClick={() => previewFile(file)}>
                      <Eye size={17} />
                    </button>

                    <button title="Download" onClick={() => downloadFile(file)}>
                      <Download size={17} />
                    </button>

                    <button title="Rename" onClick={() => renameFile(file)}>
                      <Pencil size={17} />
                    </button>

                    <button
                      title="Delete"
                      className="delete-button"
                      onClick={() => deleteFile(file)}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <footer>VaultX — Simple file sharing for everyone.</footer>
      </main>

      {/* DRAG OVERLAY */}
      {dragActive && (
        <div className="drag-overlay">
          <div>
            <Upload size={45} />
            <h2>Drop Files to Upload</h2>
            <p>Release your files to upload them to VaultX.</p>
          </div>
        </div>
      )}

      {previewLoading && (
        <div style={modalOverlay}>
          <div style={modalBox(darkMode)}>
            Loading preview...
          </div>
        </div>
      )}

      {preview && (
        <div style={modalOverlay} onClick={closePreview}>
          <div
            style={modalBox(darkMode)}
            onClick={e => e.stopPropagation()}
          >
            <div style={modalHeader}>
              <strong>{preview.file.file_name}</strong>

              <button
                onClick={closePreview}
                style={closeButton(darkMode)}
                title="Close preview"
              >
                <X size={22} />
              </button>
            </div>

            <div style={previewArea}>
              {preview.type === 'image' && (
                <img
                  src={preview.url}
                  alt={preview.file.file_name}
                  style={mediaStyle}
                />
              )}

              {preview.type === 'pdf' && (
                <iframe
                  src={preview.url}
                  title={preview.file.file_name}
                  style={iframeStyle}
                />
              )}

              {preview.type === 'video' && (
                <video
                  src={preview.url}
                  controls
                  autoPlay
                  style={mediaStyle}
                />
              )}

              {preview.type === 'audio' && (
                <div style={audioStyle}>
                  <File size={55} />
                  <h3>{preview.file.file_name}</h3>
                  <audio src={preview.url} controls />
                </div>
              )}

              {preview.type === 'unsupported' && (
                <div style={audioStyle}>
                  <File size={55} />
                  <h3>Preview not available</h3>
                  <p>This file type cannot be previewed.</p>
                  <button
                    className="upload-button"
                    onClick={() => downloadFile(preview.file)}
                  >
                    <Download size={17} /> Download File
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const modalOverlay = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.75)',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  padding: '20px',
  zIndex: 9999
}

const modalBox = darkMode => ({
  width: '100%',
  maxWidth: '1000px',
  maxHeight: '90vh',
  background: darkMode ? '#171a23' : '#ffffff',
  color: darkMode ? '#ffffff' : '#172033',
  borderRadius: '14px',
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
  boxShadow: '0 20px 70px rgba(0,0,0,0.4)'
})

const modalHeader = {
  padding: '16px 20px',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '15px',
  borderBottom: '1px solid rgba(128,128,128,0.25)'
}

const closeButton = darkMode => ({
  border: 'none',
  background: 'transparent',
  color: darkMode ? '#ffffff' : '#172033',
  cursor: 'pointer',
  display: 'flex'
})

const previewArea = {
  minHeight: '250px',
  maxHeight: '78vh',
  padding: '15px',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  overflow: 'auto'
}

const mediaStyle = {
  maxWidth: '100%',
  maxHeight: '72vh',
  objectFit: 'contain'
}

const iframeStyle = {
  width: '100%',
  height: '75vh',
  border: 'none'
}

const audioStyle = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '20px',
  padding: '40px',
  textAlign: 'center'
}