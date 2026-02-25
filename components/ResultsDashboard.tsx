import React, { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { StudentProfile, Activity, ActivityStatus, Course, User } from '../types';

interface ResultsDashboardProps {
  type: 'STUDENT' | 'TEACHER' | 'GLOBAL';
  profiles: StudentProfile[];
  activities: Activity[];
  courses: Course[];
  teachers: User[];
  onBack: () => void;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];

const ResultsDashboard: React.FC<ResultsDashboardProps> = ({ type, profiles, activities, courses, teachers, onBack }) => {
  
  // --- DATA PROCESSING ---

  const targetData = useMemo(() => {
      if (type === 'TEACHER') return teachers;
      if (type === 'GLOBAL') return [...profiles, ...teachers];
      return profiles;
  }, [type, profiles, teachers]);

  // 1. Activity Completion Status (Pie Chart) - Only for Students or Global (filtered)
  const completionData = useMemo(() => {
    if (type === 'TEACHER') return []; // Teachers don't do activities
    const completed = activities.filter(a => a.status === ActivityStatus.COMPLETED).length;
    const pending = activities.filter(a => a.status !== ActivityStatus.COMPLETED).length;
    return [
      { name: 'Completadas', value: completed },
      { name: 'Pendientes', value: pending },
    ];
  }, [activities, type]);

  // 2. Likert Scale Averages (Bar Chart) - Only for Students
  const likertData = useMemo(() => {
    if (type !== 'STUDENT') return [];
    const itemScores: Record<string, { sum: number; count: number }> = {};
    
    profiles.forEach(p => {
      Object.entries(p.likertScores).forEach(([itemId, score]) => {
        if (!itemScores[itemId]) itemScores[itemId] = { sum: 0, count: 0 };
        itemScores[itemId].sum += score as number;
        itemScores[itemId].count += 1;
      });
    });

    return Object.entries(itemScores).map(([itemId, { sum, count }]) => ({
      name: `Ítem ${itemId}`,
      promedio: Number((sum / count).toFixed(2)),
    }));
  }, [profiles, type]);

  // 3. Impact Survey Comparison (Pre vs Post) - Bar Chart
  const impactData = useMemo(() => {
    const codes = new Set<string>();
    const preSums: Record<string, { sum: number; count: number }> = {};
    const postSums: Record<string, { sum: number; count: number }> = {};

    targetData.forEach((p: any) => {
      const id = p.anonymousCode || p.name || p.id;
      if (p.preSurveyScores) {
        Object.entries(p.preSurveyScores as Record<string, number>).forEach(([code, score]) => {
          codes.add(code);
          if (!preSums[code]) preSums[code] = { sum: 0, count: 0 };
          preSums[code].sum += score;
          preSums[code].count += 1;
        });
      }
      if (p.postSurveyScores) {
        Object.entries(p.postSurveyScores as Record<string, number>).forEach(([code, score]) => {
          codes.add(code);
          if (!postSums[code]) postSums[code] = { sum: 0, count: 0 };
          postSums[code].sum += score;
          postSums[code].count += 1;
        });
      }
    });

    return Array.from(codes).map(code => ({
      name: code,
      Pre: preSums[code] ? Number((preSums[code].sum / preSums[code].count).toFixed(2)) : 0,
      Post: postSums[code] ? Number((postSums[code].sum / postSums[code].count).toFixed(2)) : 0,
    }));
  }, [targetData]);


  // 4. Key Dimensions (Pre vs Post)
  const { dimensionsDataPre, dimensionsDataPost, dimensionsDataCompare } = useMemo(() => {
    const dimensions = [
      { key: 'motivacion', label: 'Motivación' },
      { key: 'participacion', label: 'Participación' },
      { key: 'autonomia', label: 'Autonomía' },
      { key: 'competencia', label: 'Competencia' },
      { key: 'integracion_tec', label: 'Integración Tec.' },
      { key: 'iag', label: 'Uso de IAG' },
      { key: 'aprendizaje_sig', label: 'Aprendizaje Sig.' },
    ];

    const aggPre: Record<string, { sum: number; count: number }> = {};
    const aggPost: Record<string, { sum: number; count: number }> = {};
    
    dimensions.forEach(d => {
        aggPre[d.key] = { sum: 0, count: 0 };
        aggPost[d.key] = { sum: 0, count: 0 };
    });

    targetData.forEach((p: any) => {
        // PRE
        if (p.preSurveyScores) {
            Object.entries(p.preSurveyScores as Record<string, number>).forEach(([key, score]) => {
                 if (aggPre[key]) {
                    aggPre[key].sum += score;
                    aggPre[key].count += 1;
                 }
            });
        }
        // POST
        if (p.postSurveyScores) {
            Object.entries(p.postSurveyScores as Record<string, number>).forEach(([key, score]) => {
                if (aggPost[key]) {
                    aggPost[key].sum += score;
                    aggPost[key].count += 1;
                }
            });
        }
    });

    const formatData = (agg: typeof aggPre) => dimensions.map(d => ({
      subject: d.label,
      A: agg[d.key].count > 0 ? Number((agg[d.key].sum / agg[d.key].count).toFixed(2)) : 0,
      fullMark: 5,
    }));

    const dimensionsDataCompare = dimensions.map(d => ({
      subject: d.label,
      Pre: aggPre[d.key].count > 0 ? Number((aggPre[d.key].sum / aggPre[d.key].count).toFixed(2)) : 0,
      Post: aggPost[d.key].count > 0 ? Number((aggPost[d.key].sum / aggPost[d.key].count).toFixed(2)) : 0,
      fullMark: 5,
    }));

    return {
        dimensionsDataPre: formatData(aggPre),
        dimensionsDataPost: formatData(aggPost),
        dimensionsDataCompare
    };
  }, [targetData]);

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-fade-in p-4 pb-20">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-center gap-6">
        <button 
          onClick={onBack} 
          className="group flex items-center gap-3 bg-white border-4 border-black px-6 py-3 rounded-full shadow-[6px_6px_0px_rgba(0,0,0,1)] hover:bg-yellow-400 hover:shadow-none hover:translate-x-[6px] hover:translate-y-[6px] transition-all"
        >
          <div className="w-8 h-8 bg-black rounded-full flex items-center justify-center group-hover:bg-white transition-colors">
             <span className="text-white text-lg font-black pb-1 group-hover:text-black group-hover:-translate-x-1 transition-transform">←</span>
          </div>
          <span className="font-black text-xs uppercase tracking-widest text-black">Volver</span>
        </button>
        
        <div className="text-center">
            <h2 className="text-4xl md:text-6xl font-black uppercase italic tracking-tighter leading-none">
                RESULTADOS <span className={type === 'STUDENT' ? "text-teal-500" : type === 'TEACHER' ? "text-indigo-500" : "text-slate-500"}>
                    {type === 'STUDENT' ? 'ESTUDIANTES' : type === 'TEACHER' ? 'DOCENTES' : 'GLOBAL'}
                </span>
            </h2>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mt-2">
                Análisis de Métricas y Progreso
            </p>
        </div>
        <div className="w-[120px]"></div> {/* Spacer for alignment */}
      </div>

      {/* Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* 1. Activity Status Pie Chart - Only for Students */}
        {type === 'STUDENT' && (
            <div className="bg-white p-4 md:p-8 rounded-[40px] border-8 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)] flex flex-col">
                <h3 className="text-2xl font-black uppercase italic tracking-tighter mb-6 border-b-4 border-slate-100 pb-2">
                    Estado de Misiones
                </h3>
                <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie
                                data={completionData}
                                cx="50%"
                                cy="50%"
                                labelLine={false}
                                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                outerRadius={100}
                                fill="#8884d8"
                                dataKey="value"
                            >
                                {completionData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                            </Pie>
                            <Tooltip />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </div>
            </div>
        )}

        {/* 2. Likert Profile Averages - Only for Students */}
        {type === 'STUDENT' && (
            <div className="bg-white p-4 md:p-8 rounded-[40px] border-8 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)] flex flex-col">
                <h3 className="text-2xl font-black uppercase italic tracking-tighter mb-6 border-b-4 border-slate-100 pb-2">
                    Perfil de Aprendizaje (Promedio)
                </h3>
                <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                            data={likertData}
                            margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                        >
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="name" tick={{fontSize: 10}} interval={0} angle={-45} textAnchor="end" height={60} />
                            <YAxis domain={[0, 5]} />
                            <Tooltip />
                            <Bar dataKey="promedio" fill="#8884d8" radius={[10, 10, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>
        )}

        {/* 3. Impact Survey Comparison (Full Width) */}
        <div className="lg:col-span-2 bg-white p-4 md:p-8 rounded-[40px] border-8 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)] flex flex-col">
            <h3 className="text-2xl font-black uppercase italic tracking-tighter mb-6 border-b-4 border-slate-100 pb-2">
                Impacto Educativo (Pre vs Post)
            </h3>
            <div className="h-[400px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={impactData}
                        margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                    >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis domain={[0, 5]} />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="Pre" fill="#FF8042" name="Diagnóstico Inicial" radius={[10, 10, 0, 0]} />
                        <Bar dataKey="Post" fill="#00C49F" name="Valoración Final" radius={[10, 10, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
            </div>
            <p className="text-xs text-slate-500 mt-4 text-center font-bold uppercase">
                Comparativa de promedios entre la encuesta inicial y final.
            </p>
        </div>

        {/* 4. Dimensiones Clave (ANTES DE TAEGEN) */}
        <div className="bg-white p-4 md:p-8 rounded-[40px] border-8 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)] flex flex-col">
            <h3 className="text-2xl font-black uppercase italic tracking-tighter mb-6 border-b-4 border-slate-100 pb-2">
                ANTES DE TAEGEN
            </h3>
            <div className="h-[400px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={dimensionsDataPre}
                        layout="vertical"
                        margin={{ top: 20, right: 30, left: 100, bottom: 5 }}
                    >
                        <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={true} />
                        <XAxis type="number" domain={[0, 5]} hide />
                        <YAxis 
                            dataKey="subject" 
                            type="category" 
                            width={150} 
                            tick={{fontSize: 11, fontWeight: 'bold', fill: '#333'}} 
                            axisLine={false}
                            tickLine={false}
                        />
                        <Tooltip 
                            cursor={{fill: 'transparent'}}
                            contentStyle={{borderRadius: '12px', border: '2px solid #000', boxShadow: '4px 4px 0px rgba(0,0,0,0.2)'}}
                        />
                        <Bar dataKey="A" radius={[0, 10, 10, 0]} barSize={20} background={{ fill: '#f3f4f6' }}>
                            {dimensionsDataPre.map((entry, index) => (
                                <Cell key={`cell-pre-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>

        {/* 5. Dimensiones Clave (DESPUES DE TAEGEN) */}
        <div className="bg-white p-4 md:p-8 rounded-[40px] border-8 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)] flex flex-col">
            <h3 className="text-2xl font-black uppercase italic tracking-tighter mb-6 border-b-4 border-slate-100 pb-2">
                DESPUES DE TAEGEN
            </h3>
            <div className="h-[400px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={dimensionsDataPost}
                        layout="vertical"
                        margin={{ top: 20, right: 30, left: 100, bottom: 5 }}
                    >
                        <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={true} />
                        <XAxis type="number" domain={[0, 5]} hide />
                        <YAxis 
                            dataKey="subject" 
                            type="category" 
                            width={150} 
                            tick={{fontSize: 11, fontWeight: 'bold', fill: '#333'}} 
                            axisLine={false}
                            tickLine={false}
                        />
                        <Tooltip 
                            cursor={{fill: 'transparent'}}
                            contentStyle={{borderRadius: '12px', border: '2px solid #000', boxShadow: '4px 4px 0px rgba(0,0,0,0.2)'}}
                        />
                        <Bar dataKey="A" radius={[0, 10, 10, 0]} barSize={20} background={{ fill: '#f3f4f6' }}>
                            {dimensionsDataPost.map((entry, index) => (
                                <Cell key={`cell-post-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>

        {/* 6. Comparativa Pre-Post */}
        <div className="lg:col-span-2 bg-white p-4 md:p-8 rounded-[40px] border-8 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)] flex flex-col">
            <h3 className="text-2xl font-black uppercase italic tracking-tighter mb-6 border-b-4 border-slate-100 pb-2">
                COMPARATIVA PRE-POST
            </h3>
            <div className="h-[500px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={dimensionsDataCompare}
                        layout="vertical"
                        margin={{ top: 20, right: 30, left: 100, bottom: 5 }}
                        barGap={5}
                    >
                        <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={true} />
                        <XAxis type="number" domain={[0, 5]} hide />
                        <YAxis 
                            dataKey="subject" 
                            type="category" 
                            width={150} 
                            tick={{fontSize: 11, fontWeight: 'bold', fill: '#333'}} 
                            axisLine={false}
                            tickLine={false}
                        />
                        <Tooltip 
                            cursor={{fill: 'transparent'}}
                            contentStyle={{borderRadius: '12px', border: '2px solid #000', boxShadow: '4px 4px 0px rgba(0,0,0,0.2)'}}
                        />
                        <Legend wrapperStyle={{paddingTop: '20px'}} />
                        <Bar dataKey="Pre" name="ANTES (Pre)" radius={[0, 10, 10, 0]} barSize={10} background={{ fill: '#f3f4f6' }}>
                            {dimensionsDataCompare.map((entry, index) => (
                                <Cell key={`cell-pre-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Bar>
                        <Bar dataKey="Post" name="DESPUES (Post)" radius={[0, 10, 10, 0]} barSize={25} background={{ fill: '#f3f4f6' }}>
                            {dimensionsDataCompare.map((entry, index) => (
                                <Cell key={`cell-post-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
            <p className="text-xs text-slate-500 mt-4 text-center font-bold uppercase">
                Comparación directa por dimensión. Grosor indica momento de evaluación.
            </p>
        </div>

        {/* 7. Raw Data Table (Scrollable) */}
        <div className="lg:col-span-2 bg-white p-4 md:p-8 rounded-[40px] border-8 border-black shadow-[12px_12px_0px_rgba(0,0,0,1)] flex flex-col">
            <h3 className="text-2xl font-black uppercase italic tracking-tighter mb-6 border-b-4 border-slate-100 pb-2">
                Datos Detallados por Individuo
            </h3>
            <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-700 uppercase bg-slate-100 font-black">
                        <tr>
                            <th className="px-6 py-3 rounded-tl-lg">ID / Código / Nombre</th>
                            <th className="px-6 py-3">Perfil Completo</th>
                            <th className="px-6 py-3">Encuesta Pre</th>
                            <th className="px-6 py-3 rounded-tr-lg">Encuesta Post</th>
                        </tr>
                    </thead>
                    <tbody>
                        {targetData.map((item: any) => {
                            const id = item.anonymousCode || item.name || item.id;
                            const hasPre = item.preSurveyScores && Object.keys(item.preSurveyScores).length > 0;
                            const hasPost = item.postSurveyScores && Object.keys(item.postSurveyScores).length > 0;
                            const isComplete = item.isProfileComplete || (hasPre && hasPost); // Fallback for teachers

                            return (
                                <tr key={id} className="bg-white border-b hover:bg-slate-50">
                                    <td className="px-6 py-4 font-bold font-mono">{id}</td>
                                    <td className="px-6 py-4">
                                        {isComplete ? (
                                            <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded border border-emerald-400">SI</span>
                                        ) : (
                                            <span className="bg-red-100 text-red-800 text-xs font-bold px-2.5 py-0.5 rounded border border-red-400">NO</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        {hasPre ? (
                                            <span className="text-emerald-600 font-black">✓</span>
                                        ) : (
                                            <span className="text-slate-300">-</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        {hasPost ? (
                                            <span className="text-emerald-600 font-black">✓</span>
                                        ) : (
                                            <span className="text-slate-300">-</span>
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>

      </div>
    </div>
  );
};

export default ResultsDashboard;
