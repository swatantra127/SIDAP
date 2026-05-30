import { useQuery } from '@tanstack/react-query';
import { alertsApi } from '../services/api';
import { BellIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { format } from 'date-fns';

export default function Alerts() {
  const { data: alerts, isLoading } = useQuery({
    queryKey: ['alerts'],
    queryFn: async () => {
      const response = await alertsApi.getAlerts(50);
      return response.data.alerts;
    },
    refetchInterval: 5000, // Refetch every 5 seconds
  });

  const { data: rules } = useQuery({
    queryKey: ['alert-rules'],
    queryFn: async () => {
      const response = await alertsApi.getRules();
      return response.data.rules;
    },
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Alerts</h1>
        <p className="mt-1 text-sm text-gray-500">
          Monitor and manage system alerts
        </p>
      </div>

      {/* Alert Rules */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Alert Rules</h2>
        </div>
        <div className="p-6 space-y-3">
          {rules?.map((rule: any) => (
            <div key={rule.rule_id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <h3 className="font-medium text-gray-900">{rule.rule_name}</h3>
                <p className="text-sm text-gray-500">{rule.condition_type}: {rule.threshold_value}</p>
              </div>
              <span className={`px-3 py-1 text-xs font-medium rounded-full ${
                rule.severity === 'critical' ? 'bg-red-100 text-red-800' :
                rule.severity === 'high' ? 'bg-orange-100 text-orange-800' :
                rule.severity === 'medium' ? 'bg-yellow-100 text-yellow-800' :
                'bg-blue-100 text-blue-800'
              }`}>
                {rule.severity}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Alerts */}
      <div className="bg-white rounded-lg shadow">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Recent Alerts</h2>
        </div>
        <div className="divide-y divide-gray-200">
          {isLoading ? (
            <div className="p-6 text-center">Loading...</div>
          ) : alerts && alerts.length > 0 ? (
            alerts.map((alert: any) => (
              <div key={alert._id} className="p-6 hover:bg-gray-50 transition-colors">
                <div className="flex items-start">
                  <div className={`p-2 rounded-full ${
                    alert.severity === 'critical' ? 'bg-red-100' :
                    alert.severity === 'high' ? 'bg-orange-100' :
                    alert.severity === 'medium' ? 'bg-yellow-100' :
                    'bg-blue-100'
                  }`}>
                    <ExclamationTriangleIcon className={`w-5 h-5 ${
                      alert.severity === 'critical' ? 'text-red-600' :
                      alert.severity === 'high' ? 'text-orange-600' :
                      alert.severity === 'medium' ? 'text-yellow-600' :
                      'text-blue-600'
                    }`} />
                  </div>
                  <div className="ml-4 flex-1">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-medium text-gray-900">{alert.rule_name}</h3>
                      <span className="text-xs text-gray-500">
                        {format(new Date(alert.timestamp), 'MMM d, HH:mm:ss')}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-gray-600">{alert.message}</p>
                    <div className="mt-2 flex items-center space-x-4 text-xs text-gray-500">
                      <span>Device: {alert.device_id}</span>
                      <span>Sensor: {alert.sensor_type}</span>
                      <span>Value: {alert.value}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="p-6 text-center text-gray-500">No alerts</div>
          )}
        </div>
      </div>
    </div>
  );
}
