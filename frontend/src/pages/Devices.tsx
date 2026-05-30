import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { devicesApi } from '../services/api';
import { PlusIcon, CpuChipIcon, XMarkIcon, ClipboardDocumentIcon, CheckIcon, KeyIcon } from '@heroicons/react/24/outline';

export default function Devices() {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [apiKeyModal, setApiKeyModal] = useState<{ deviceName: string; apiKey: string } | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const queryClient = useQueryClient();

  const { data: devices, isLoading, error } = useQuery({
    queryKey: ['devices'],
    queryFn: async () => {
      const response = await devicesApi.getAll();
      return response.data.devices || [];
    },
  });

  const createDevice = useMutation({
    mutationFn: (data: any) => devicesApi.create(data),
    onSuccess: (response: any) => {
      queryClient.invalidateQueries({ queryKey: ['devices'] });
      setShowCreateModal(false);
      // Show API key modal if key was generated
      if (response.data?.api_key) {
        setApiKeyModal({
          deviceName: response.data.device?.device_name || 'New Device',
          apiKey: response.data.api_key,
        });
      } else {
        setNotification({ type: 'success', message: 'Device created successfully!' });
        setTimeout(() => setNotification(null), 3000);
      }
    },
    onError: (error: any) => {
      setNotification({ 
        type: 'error', 
        message: error.response?.data?.message || 'Failed to create device' 
      });
      setTimeout(() => setNotification(null), 5000);
    },
  });

  return (
    <div className="space-y-6">
      {/* Notification */}
      {notification && (
        <div className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg ${
          notification.type === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
        }`}>
          <div className="flex items-center gap-2">
            <span>{notification.message}</span>
            <button onClick={() => setNotification(null)} className="text-current hover:opacity-70">
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Devices</h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage your IoT devices
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors"
        >
          <PlusIcon className="w-5 h-5 mr-2" />
          Add Device
        </button>
      </div>

      {/* Devices Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
        </div>
      ) : error ? (
        <div className="text-center py-12">
          <p className="text-red-600">Error loading devices. Please try again.</p>
        </div>
      ) : devices && devices.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {devices.map((device: any) => (
            <DeviceCard
              key={device.device_id}
              device={device}
              onApiKeyGenerated={(deviceName, apiKey) => setApiKeyModal({ deviceName, apiKey })}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
          <CpuChipIcon className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-medium text-gray-900">No devices</h3>
          <p className="mt-1 text-sm text-gray-500">Get started by adding a new device.</p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="mt-4 inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
          >
            <PlusIcon className="w-5 h-5 mr-2" />
            Add Device
          </button>
        </div>
      )}

      {/* Create Device Modal */}
      {showCreateModal && (
        <CreateDeviceModal
          onClose={() => setShowCreateModal(false)}
          onSubmit={(data) => createDevice.mutate(data)}
          isLoading={createDevice.isPending}
          error={createDevice.error as any}
        />
      )}

      {/* API Key Modal */}
      {apiKeyModal && (
        <ApiKeyModal
          deviceName={apiKeyModal.deviceName}
          apiKey={apiKeyModal.apiKey}
          onClose={() => {
            setApiKeyModal(null);
            setNotification({ type: 'success', message: 'Device created successfully!' });
            setTimeout(() => setNotification(null), 3000);
          }}
        />
      )}
    </div>
  );
}

function DeviceCard({ device, onApiKeyGenerated }: { device: any; onApiKeyGenerated: (deviceName: string, apiKey: string) => void }) {
  const [generatingKey, setGeneratingKey] = useState(false);
  const handleGenerateApiKey = async () => {
    setGeneratingKey(true);
    try {
      const response = await devicesApi.generateApiKey(device.device_id, device.device_name);
      onApiKeyGenerated(device.device_name, response.data.api_key.key);
    } catch (err) {
      console.error('Failed to generate API key', err);
    } finally {
      setGeneratingKey(false);
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, { bg: string; text: string; dot: string }> = {
      active: { bg: 'bg-green-50', text: 'text-green-700', dot: 'bg-green-400' },
      inactive: { bg: 'bg-gray-50', text: 'text-gray-700', dot: 'bg-gray-400' },
      maintenance: { bg: 'bg-yellow-50', text: 'text-yellow-700', dot: 'bg-yellow-400' },
      provisioning: { bg: 'bg-blue-50', text: 'text-blue-700', dot: 'bg-blue-400' },
    };
    return colors[status] || colors.inactive;
  };

  const statusColor = getStatusColor(device.status);

  return (
    <div className="bg-white rounded-lg shadow hover:shadow-xl transition-all duration-200 p-6 border border-gray-200 hover:border-indigo-300">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-gradient-to-br from-indigo-500 to-indigo-600 rounded-lg shadow-sm">
            <CpuChipIcon className="w-6 h-6 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">{device.device_name}</h3>
            <p className="text-sm text-gray-500 capitalize">{device.device_type}</p>
          </div>
        </div>
        <div className={`px-2.5 py-1 rounded-full text-xs font-medium ${statusColor.bg} ${statusColor.text} flex items-center gap-1.5`}>
          <div className={`w-2 h-2 rounded-full ${statusColor.dot}`} />
          <span className="capitalize">{device.status || 'unknown'}</span>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex justify-between items-center text-sm">
          <span className="text-gray-500 font-medium">Firmware:</span>
          <span className="text-gray-900 font-mono text-xs bg-gray-100 px-2 py-1 rounded">
            {device.firmware_version}
          </span>
        </div>
        <div className="flex justify-between items-center text-sm">
          <span className="text-gray-500 font-medium">Location:</span>
          <span className="text-gray-900">{device.location || 'Not set'}</span>
        </div>
        {device.last_seen && (
          <div className="flex justify-between items-center text-sm">
            <span className="text-gray-500 font-medium">Last Seen:</span>
            <span className="text-gray-900">{new Date(device.last_seen).toLocaleDateString()}</span>
          </div>
        )}
      </div>

      {/* API Key prefix */}
      <div className="mt-3 flex items-center gap-2 bg-gray-50 rounded-md px-3 py-2">
        <KeyIcon className="w-4 h-4 text-gray-400 shrink-0" />
        <span className="text-xs text-gray-500 font-medium">API Key:</span>
        {device.api_key_prefix ? (
          <span className="text-xs font-mono text-gray-700 truncate">
            {device.api_key_prefix}••••••••
          </span>
        ) : (
          <button
            onClick={handleGenerateApiKey}
            disabled={generatingKey}
            className="text-xs text-indigo-600 hover:text-indigo-700 font-medium disabled:opacity-50"
          >
            {generatingKey ? 'Generating...' : '+ Generate API Key'}
          </button>
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-gray-200 flex gap-2">
        <button className="flex-1 text-sm font-medium text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 py-2 rounded-md transition-colors">
          View Details
        </button>
        <button className="flex-1 text-sm font-medium text-gray-600 hover:text-gray-700 hover:bg-gray-50 py-2 rounded-md transition-colors">
          Settings
        </button>
      </div>
    </div>
  );
}

function ApiKeyModal({
  deviceName,
  apiKey,
  onClose,
}: {
  deviceName: string;
  apiKey: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
      <div className="flex items-center justify-center min-h-screen px-4">
        <div className="fixed inset-0 bg-gray-500 bg-opacity-75" />
        <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full p-6 z-10">
          {/* Header */}
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-green-100 rounded-full">
              <KeyIcon className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Device API Key</h3>
              <p className="text-sm text-gray-500">{deviceName}</p>
            </div>
          </div>

          {/* Warning banner */}
          <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-md flex gap-2">
            <span className="text-amber-500 text-lg leading-none">⚠️</span>
            <p className="text-sm text-amber-800">
              <strong>Save this API key now.</strong> It will not be shown again. Your device needs this key to send data to the system.
            </p>
          </div>

          {/* API Key display */}
          <div className="mb-4">
            <label className="block text-xs font-medium text-gray-500 mb-1 uppercase tracking-wide">API Key</label>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-gray-900 text-green-400 text-xs font-mono px-3 py-3 rounded-md break-all">
                {apiKey}
              </code>
              <button
                onClick={handleCopy}
                className="shrink-0 p-2 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-md transition-colors"
                title="Copy to clipboard"
              >
                {copied ? (
                  <CheckIcon className="w-5 h-5 text-green-500" />
                ) : (
                  <ClipboardDocumentIcon className="w-5 h-5" />
                )}
              </button>
            </div>
            {copied && <p className="text-xs text-green-600 mt-1">✓ Copied to clipboard!</p>}
          </div>

          {/* Usage hint */}
          <div className="mb-5 p-3 bg-gray-50 rounded-md">
            <p className="text-xs text-gray-500 font-medium mb-1">Usage in device requests:</p>
            <code className="text-xs text-gray-700 font-mono">x-api-key: {apiKey.substring(0, 20)}...</code>
          </div>

          <button
            onClick={onClose}
            className="w-full px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 transition-colors"
          >
            I've saved my API key
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusIndicator({ status }: { status: string }) {
  const colors: Record<string, string> = {
    active: 'bg-green-400',
    inactive: 'bg-gray-400',
    maintenance: 'bg-yellow-400',
    provisioning: 'bg-blue-400',
  };

  return (
    <div className="flex items-center gap-2">
      <div className={`w-2 h-2 rounded-full ${colors[status] || 'bg-gray-400'} animate-pulse`} />
      <span className="text-xs font-medium text-gray-600 capitalize">{status || 'unknown'}</span>
    </div>
  );
}

function CreateDeviceModal({
  onClose,
  onSubmit,
  isLoading,
  error,
}: {
  onClose: () => void;
  onSubmit: (data: any) => void;
  isLoading: boolean;
  error?: any;
}) {
  const [formData, setFormData] = useState({
    device_name: '',
    device_type: 'sensor',
    firmware_version: '1.0.0',
    location: '',
    metadata: {},
  });

  // Handle ESC key to close modal
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  // Prevent body scroll when modal is open
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(formData);
  };

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 overflow-y-auto"
      onClick={handleOverlayClick}
      aria-labelledby="modal-title"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        {/* Background overlay with animation */}
        <div
          className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity"
          aria-hidden="true"
        />

        {/* Center modal vertically */}
        <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">
          &#8203;
        </span>

        {/* Modal panel */}
        <div className="relative inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
          <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
            {/* Header */}
            <div className="flex items-start justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900" id="modal-title">
                Add New Device
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="rounded-md text-gray-400 hover:text-gray-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
              >
                <span className="sr-only">Close</span>
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            {/* Error message */}
            {error && (
              <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-md">
                <p className="text-sm text-red-800">
                  {error.response?.data?.message || 'Failed to create device. Please try again.'}
                </p>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="device_name" className="block text-sm font-medium text-gray-700 mb-1">
                  Device Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="device_name"
                  required
                  value={formData.device_name}
                  onChange={(e) =>
                    setFormData({ ...formData, device_name: e.target.value })
                  }
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                  placeholder="e.g., Temperature Sensor 01"
                  disabled={isLoading}
                />
              </div>

              <div>
                <label htmlFor="device_type" className="block text-sm font-medium text-gray-700 mb-1">
                  Device Type <span className="text-red-500">*</span>
                </label>
                <select
                  id="device_type"
                  value={formData.device_type}
                  onChange={(e) =>
                    setFormData({ ...formData, device_type: e.target.value })
                  }
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                  disabled={isLoading}
                >
                  <option value="sensor">Sensor</option>
                  <option value="actuator">Actuator</option>
                  <option value="gateway">Gateway</option>
                  <option value="controller">Controller</option>
                </select>
              </div>

              <div>
                <label htmlFor="firmware_version" className="block text-sm font-medium text-gray-700 mb-1">
                  Firmware Version <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="firmware_version"
                  required
                  value={formData.firmware_version}
                  onChange={(e) =>
                    setFormData({ ...formData, firmware_version: e.target.value })
                  }
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                  placeholder="e.g., 1.0.0"
                  disabled={isLoading}
                />
              </div>

              <div>
                <label htmlFor="location" className="block text-sm font-medium text-gray-700 mb-1">
                  Location <span className="text-gray-400 text-xs">(Optional)</span>
                </label>
                <input
                  type="text"
                  id="location"
                  value={formData.location}
                  onChange={(e) =>
                    setFormData({ ...formData, location: e.target.value })
                  }
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
                  placeholder="e.g., Building A, Floor 2"
                  disabled={isLoading}
                />
              </div>

              {/* Form actions */}
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200 mt-5">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isLoading}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isLoading ? (
                    <>
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Creating...
                    </>
                  ) : (
                    'Create Device'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
