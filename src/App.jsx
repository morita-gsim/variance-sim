'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';

// Box-Muller法による正規乱数生成
function boxMullerTransform() {
  let u = 0,
    v = 0;
  // 0 を回避
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function generateNormalRandom(mean, variance) {
  const safeVariance = Math.max(Number(variance) || 0, 1e-8); // 負・ゼロ回避
  const stdDev = Math.sqrt(safeVariance);
  return boxMullerTransform() * stdDev + mean;
}

const App = () => {
  // パラメータ
  const [populationMean, setPopulationMean] = useState(300);
  const [populationVarianceInput, setPopulationVarianceInput] = useState(100);
  const [sampleSize, setSampleSize] = useState(5); // n
  const [trialCount, setTrialCount] = useState(10000); // シミュレーション回数

  // 結果ステート
  const [chartData, setChartData] = useState([]);
  const [stats, setStats] = useState({
    avgUnbiased: 0,
    avgBiased: 0,
    theoreticalBiased: 0,
  });
  const [isCalculating, setIsCalculating] = useState(false);

  // アンマウント時のクリーンアップ用
  const timerRef = useRef(null);

  // 入力値から安全な母分散を計算
  const populationVariance = Math.max(
    Number(populationVarianceInput) || 0,
    1e-8,
  );

  // シミュレーション実行関数
  const runSimulation = useCallback(() => {
    if (sampleSize < 2 || trialCount <= 0) return;

    setIsCalculating(true);

    // 既存のタイマーがあればキャンセル
    if (timerRef.current) clearTimeout(timerRef.current);

    // UI描画をブロックしないようにsetTimeoutを使用
    timerRef.current = setTimeout(() => {
      try {
        const unbiasedResults = new Array(trialCount);
        const biasedResults = new Array(trialCount);
        let sumUnbiased = 0;
        let sumBiased = 0;

        for (let i = 0; i < trialCount; i++) {
          // 1. サンプルの生成
          const samples = new Array(sampleSize);
          for (let j = 0; j < sampleSize; j++) {
            samples[j] = generateNormalRandom(
              populationMean,
              populationVariance,
            );
          }

          // 2. 標本平均の計算
          const sampleMean =
            samples.reduce((a, b) => a + b, 0) / sampleSize;

          // 3. 偏差平方和の計算
          let squaredDiffSum = 0;
          for (let j = 0; j < sampleSize; j++) {
            const diff = samples[j] - sampleMean;
            squaredDiffSum += diff * diff;
          }

          // 4. 分散の計算
          // 不偏分散 (n-1 で割る) → ここでは「標本分散 (n-1)」と呼ぶ
          const unbiased = squaredDiffSum / (sampleSize - 1);
          // n で割る方 → 母分散の計算式で推定する方法
          const biased = squaredDiffSum / sampleSize;

          unbiasedResults[i] = unbiased;
          biasedResults[i] = biased;
          sumUnbiased += unbiased;
          sumBiased += biased;
        }

        // 統計データの作成（ヒストグラム用）
        const allValues = unbiasedResults.concat(biasedResults);
        const minVal = Math.min(...allValues);
        const maxVal = Math.max(...allValues);

        const binCount = 60;
        let binWidth = (maxVal - minVal) / binCount;

        if (!isFinite(binWidth) || binWidth <= 0) {
          // すべて同じ値などで binWidth が 0 / NaN になる場合のフォールバック
          const fallbackBin = {
            bin: isFinite(minVal) ? minVal : 0,
            unbiasedFreq: unbiasedResults.length,
            biasedFreq: biasedResults.length,
          };
          setChartData([fallbackBin]);
        } else {
          const histogram = new Array(binCount);
          for (let i = 0; i < binCount; i++) {
            const binStart = minVal + i * binWidth;
            const binEnd = binStart + binWidth;
            const mid = (binStart + binEnd) / 2;
            histogram[i] = {
              bin: Number(mid.toFixed(2)),
              unbiasedFreq: 0,
              biasedFreq: 0,
            };
          }

          const addToBin = (val, type) => {
            let binIndex = Math.floor((val - minVal) / binWidth);
            if (binIndex >= binCount) binIndex = binCount - 1;
            if (binIndex < 0) binIndex = 0;
            if (type === 'unbiased')
              histogram[binIndex].unbiasedFreq += 1;
            else histogram[binIndex].biasedFreq += 1;
          };

          for (let i = 0; i < trialCount; i++)
            addToBin(unbiasedResults[i], 'unbiased');
          for (let i = 0; i < trialCount; i++)
            addToBin(biasedResults[i], 'biased');

          setChartData(histogram);
        }

        setStats({
          avgUnbiased: sumUnbiased / trialCount,
          avgBiased: sumBiased / trialCount,
          theoreticalBiased:
            (populationVariance * (sampleSize - 1)) / sampleSize,
        });
      } finally {
        setIsCalculating(false);
        timerRef.current = null;
      }
    }, 0);
  }, [populationMean, populationVariance, sampleSize, trialCount]);

  // 初回ロード時 & パラメータ変更時に実行
  useEffect(() => {
    runSimulation();
    // クリーンアップ
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [runSimulation]);

  return (
    <div className="min-h-screen p-4 md:p-8 max-w-7xl mx-auto bg-gray-50">
      <header className="mb-8 text-center">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">
          母分散の推定シミュレーション
        </h1>
        <p className="text-gray-600">
          「n-1で割る標本分散」と「母分散の計算式で推定する方法（nで割る）」の分布の違いを比較します。
          <br />
          サンプルサイズが小さいとき、分布の中心がどうずれるか確認してください。
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* コントロールパネル */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-bold mb-4 border-b pb-2">
              設定パラメータ
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  母分散 (σ²)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={populationVarianceInput}
                  onChange={(e) =>
                    setPopulationVarianceInput(e.target.value)
                  }
                  className="w-full border rounded p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                />
                <p className="text-xs text-gray-500 mt-1">
                  ※分布の目標となる真の値（0 以上を入力）
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  母平均 (μ)
                </label>
                <input
                  type="number"
                  value={populationMean}
                  onChange={(e) =>
                    setPopulationMean(Number(e.target.value))
                  }
                  className="w-full border rounded p-2 focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="bg-blue-50 p-4 rounded-md border border-blue-100">
                <label className="block text-sm font-bold text-blue-800 mb-1">
                  サンプルサイズ (n)
                </label>
                <input
                  type="range"
                  min="2"
                  max="100"
                  value={sampleSize}
                  onChange={(e) =>
                    setSampleSize(Number(e.target.value))
                  }
                  className="w-full h-2 bg-blue-200 rounded-lg appearance-none cursor-pointer"
                />
                <div className="flex justify-between text-sm mt-1">
                  <span>2</span>
                  <span className="font-bold text-lg text-blue-700">
                    {sampleSize}
                  </span>
                  <span>100</span>
                </div>
                <p className="text-xs text-blue-600 mt-1">
                  ※これを小さくすると、2つの分布の差が大きくなります。
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  試行回数
                </label>
                <select
                  value={trialCount}
                  onChange={(e) =>
                    setTrialCount(Number(e.target.value))
                  }
                  className="w-full border rounded p-2"
                >
                  <option value={1000}>1,000回</option>
                  <option value={5000}>5,000回</option>
                  <option value={10000}>10,000回</option>
                  <option value={50000}>50,000回</option>
                </select>
              </div>

              <button
                onClick={runSimulation}
                disabled={isCalculating}
                className={`w-full py-3 px-4 rounded font-bold text-white transition ${
                  isCalculating
                    ? 'bg-gray-400 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 shadow-md'
                }`}
              >
                {isCalculating ? '計算中...' : 'シミュレーション実行'}
              </button>
            </div>
          </div>

          {/* 結果サマリー */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-bold mb-4 border-b pb-2">
              統計結果 (平均値)
            </h2>
            <div className="space-y-4">
              <div className="p-3 bg-red-50 rounded border-l-4 border-red-500">
                <div className="text-xs text-gray-500">
                  標本分散 (n-1で割る)
                </div>
                <div className="text-2xl font-bold text-red-600">
                  {stats.avgUnbiased.toFixed(2)}
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  目標値: {populationVariance} (母分散)
                </div>
              </div>

              <div className="p-3 bg-indigo-50 rounded border-l-4 border-indigo-500">
                <div className="text-xs text-gray-500">
                  母分散の計算式で推定する (nで割る)
                </div>
                <div className="text-2xl font-bold text-indigo-600">
                  {stats.avgBiased.toFixed(2)}
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  理論的期待値: {stats.theoreticalBiased.toFixed(2)} <br />
                  ((n-1)/n · σ²)
                </div>
              </div>
            </div>
            <div className="mt-4 text-sm text-gray-600 bg-gray-100 p-2 rounded">
              <strong>解説:</strong>
              <br />
              母分散の計算式で推定する方法（nで割る）は、平均的に母分散を過小評価（値が小さくなる）してしまうことがわかる。
              特にnが小さい時に顕著である。
            </div>
          </div>
        </div>

        {/* グラフエリア */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-lg shadow-md p-6 h-full flex flex-col">
            <h2 className="text-xl font-bold mb-4">
              推定値の分布 (ヒストグラム)
            </h2>
            <div className="flex-grow min-h-[400px]">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={chartData}
                    margin={{ top: 20, right: 30, left: 10, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis
                      dataKey="bin"
                      type="number"
                      domain={['dataMin', 'dataMax']}
                      tickCount={10}
                      label={{
                        value: '推定された分散の値',
                        position: 'insideBottom',
                        offset: -10,
                      }}
                    />
                    <YAxis
                      label={{
                        value: '頻度',
                        angle: -90,
                        position: 'insideLeft',
                      }}
                    />
                    <Tooltip />
                    <Legend verticalAlign="top" height={36} />

                    {/* 母分散の真の値の線 */}
                    <ReferenceLine
                      x={populationVariance}
                      stroke="#22c55e"
                      strokeWidth={2}
                      label={{
                        value: '真の母分散',
                        position: 'top',
                        fill: '#22c55e',
                      }}
                    />

                    <Area
                      type="monotone"
                      dataKey="unbiasedFreq"
                      name="標本分散 (n-1で割る)"
                      stroke="#ef4444"
                      fill="#ef4444"
                      fillOpacity={0.4}
                    />
                    <Area
                      type="monotone"
                      dataKey="biasedFreq"
                      name="母分散の計算式で推定する (nで割る)"
                      stroke="#6366f1"
                      fill="#6366f1"
                      fillOpacity={0.4}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm text-gray-400">
                  入力パラメータを確認して「シミュレーション実行」を押してください。
                </div>
              )}
            </div>
            <div className="mt-4 text-sm text-center text-gray-500">
              縦軸は{trialCount.toLocaleString()}回の試行における出現頻度
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
