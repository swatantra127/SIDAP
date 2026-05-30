import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { analyticsApi, devicesApi } from '../services/api';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

export default function Analytics() {
  const [selectedDevice, setSelectedDevice] = useState<string>('');

  const { data: devices } = useQuery({
    queryKey: ['devices'],
    queryFn: async () => {
      const response = await devicesApi.getAll();
      return response.data.devices;
    },
  });

  const { data: statistics } = useQuery({
    queryKey: ['analytics-statistics', selectedDevice],
    queryFn: async () => {
      if (!selectedDevice) return null;
      const response = await analyticsApi.getStatistics(selectedDevice);
      return response.data;
    },
    enabled: !!selectedDevice,
  });

  const { data: anomalies } = useQuery({
    queryKey: ['analytics-anomalies', selectedDevice],
    queryFn: async () => {
      if (!selectedDevice) return null;
      const firstSensorType = Object.keys(statistics?.sensors || {})[0];
      if (!firstSensorType) return null;
      const response = await analyticsApi.getAnomalies(selectedDevice, firstSensorType);
      return response.data;
    },
    enabled: !!selectedDevice && !!statistics,
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Analytics</h1>
        <p className="mt-1 text-sm text-gray-500">
          Advanced analytics and insights
        </p>
      </div>

      {/* Device Selector */}
      <div className="bg-white rounded-lg shadow p-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Select Device
        </label>
        <select
          value={selectedDevice}
          onChange={(e) => setSelectedDevice(e.target.value)}
          className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
        >
          <option value="">Choose a device...</option>
          {devices?.map((device: any) => (
            <option key={device.device_id} value={device.device_id}>
              {device.device_name}
            </option>
          ))}
        </select>
      </div>

      {/* Statistics */}
      {statistics && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {Object.entries(statistics.sensors).map(([sensorType, data]: [string, any]) => (
            <div key={sensorType} className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4 capitalize">
                {sensorType} Statistics
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <StatItem label="Mean" value={data.statistics.mean.toFixed(2)} />
                <StatItem label="Median" value={data.statistics.median.toFixed(2)} />
                <StatItem label="Min" value={data.statistics.min.toFixed(2)} />
                <StatItem label="Max" value={data.statistics.max.toFixed(2)} />
                <StatItem label="Std Dev" value={data.statistics.std.toFixed(2)} />
                <StatItem label="Count" value={data.statistics.count} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Anomalies */}
      {anomalies && anomalies.total_anomalies > 0 && (
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">
            Anomalies Detected
          </h3>
          <div className="space-y-2">
            {anomalies.anomalies.slice(0, 10).map((anomaly: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                <div>
                  <p className="text-sm font-medium text-gray-900">
                    Value: {anomaly.value.toFixed(2)}
                  </p>
                  <p className="text-xs text-gray-500">{anomaly.method}</p>
                </div>
                <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                  anomaly.severity === 'critical' ? 'bg-red-100 text-red-800' :
                  anomaly.severity === 'high' ? 'bg-orange-100 text-orange-800' :
                  'bg-yellow-100 text-yellow-800'
                }`}>
                  {anomaly.severity}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatItem({ label, value }: { label: string; value: any }) {
  return (
    <div>
      <p className="text-sm text-gray-500">{label}</p>
      <p className="text-lg font-semibold text-gray-900">{value}</p>
    </div>
  );
}
